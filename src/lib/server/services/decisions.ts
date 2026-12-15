import { and, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { error } from '@sveltejs/kit';
import { requirePermission, requireWritableCommunity, type Ctx } from '../auth/guard.js';
import { communityOf, type Reader } from '../auth/audience.js';
import { requireRead, visibleLevels, visibleTo } from '../auth/visible-to.js';
import { getDb, type Db } from '../db/index.js';
import { newId } from '../db/id.js';
import {
	clauseCoverage,
	definition,
	definitionDraft,
	definitionVersion,
	type Definition
} from '../db/schema/definitions.js';
import {
	changeLog,
	decision,
	decisionAttendee,
	decisionClause,
	type Decision
} from '../db/schema/decisions.js';
import { discussion, post, type Discussion } from '../db/schema/discussions.js';
import { membership } from '../db/schema/tenancy.js';
import { isCurrentShape } from '../../shared/linter.js';
import { countUnresolved } from './objections.js';
import { proposalToFreeze } from './discussions.js';
import {
	activeStandardView,
	DECISION_MATRIX,
	isArtifactComplete,
	sectionOf
} from './completeness.js';
import {
	answerableClauses,
	coverageByDefinition,
	definitionName,
	groupBySection,
	nameInSection,
	refsAnswered,
	sectionAnswers
} from './section-definitions.js';
import type { Normativity } from '../standard/index.js';
import { enqueue } from '../jobs/queue.js';
import { activeMemberships, notify } from './notifications.js';
import { getSearchIndex } from '../search/index.js';
import { indexDecision, indexDefinition } from './search.js';
import { registerTenantService } from './registry.js';
import { reached } from './funnel.js';

/**
 * The freeze. docs/03-data-model.md §6, §7, UI spec §5.1.
 *
 * One act producing a decision, a definition version, the clause coverage that
 * version answers, and a change-log entry — atomically, because a community that
 * has three of the four has a register that lies.
 *
 * Everything else here follows from one sentence: **a decision that cannot be
 * found, attributed and quoted a year later is worse than no decision recorded
 * at all**, because the community will believe it has one.
 */

export type Attendee = {
	membershipId?: string;
	externalName?: string;
	/** Asked at the freeze because P6 cannot go back and ask the room. */
	consentedToPublish?: boolean;
};

export type FreezeInput = {
	discussionId: string;
	/**
	 * The version to adopt. Absent means the thread's most recent, which is what
	 * the freeze did unconditionally before a version could be chosen.
	 */
	proposalPostId?: string;
	/** Minted when the form rendered. Makes one person's double submit idempotent. */
	idempotencyKey: string;
	title: string;
	type: 'constitutional' | 'strategic' | 'operational';
	mechanism: string;
	threshold?: string | null;
	tallyPresent?: number | null;
	tallyFor?: number | null;
	tallyAgainst?: number | null;
	rationale?: string | null;
	reviewDueAt?: number | null;
	attendees?: Attendee[];
	/**
	 * The clause keys the steward confirmed this text answers. Required where the
	 * section owns a clause that has to be answered; never filled in for them,
	 * because a community would then be recorded as having answered something
	 * nobody looked at (`openspec/changes/definitions-answer-clauses` D3).
	 */
	answers?: string[];
	/** Add a definition or overwrite one; asked only where there is one already (D4). */
	target?: FreezeChoice;
	/**
	 * `FreezeOptions.basis` as the form was given it. The form always sends it;
	 * absent, nothing is compared.
	 */
	basis?: string;
};

export type FreezeChoice =
	{ kind: 'new'; title: string } | { kind: 'version'; definitionId: string };

/**
 * The decision type a freeze form starts on, from the layer of what it adopts.
 *
 * RCOS §8.1.4: changes to the Layer 0 purpose, scope, invariants or identity
 * are constitutional. Everything else starts operational, a local definition
 * included. A suggestion only — `freeze` records the type the steward submits.
 */
export function suggestedDecisionType(layer: number | null): 'constitutional' | 'operational' {
	return layer === 0 ? 'constitutional' : 'operational';
}

/**
 * The year a reference carries, in the community's own timezone.
 *
 * A community in Ecuador filing at 18:00 local on 31 December must not get next
 * year's stamp because the server is in UTC. This is why `community.timezone` is
 * required rather than optional.
 */
export function decisionYear(at: number, timeZone: string): string {
	return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric' }).format(new Date(at));
}

export function formatRef(year: string, seq: number): string {
	return `DEC-${year}-${String(seq).padStart(3, '0')}`;
}

/**
 * The next reference in this community's register, for a decision about to be
 * written in the caller's transaction.
 *
 * Allocated inside that transaction, so a write that rolls back consumes no
 * number and the next one takes it — the register stays gapless. SQLite
 * serialises writers, which is what makes `max + 1` correct without a counter
 * row; Postgres will need `SELECT … FOR UPDATE` (docs/00 §5). One function, for
 * the freeze and for publishing, so there is one way a number is taken.
 */
export function allocateRef(tx: Db, ctx: Ctx, now: number): { seq: number; ref: string } {
	const [highest] = tx
		.select({ seq: sql<number>`coalesce(max(${decision.seq}), 0)` })
		.from(decision)
		.where(eq(decision.communityId, ctx.community.id))
		.all();
	const seq = (highest?.seq ?? 0) + 1;
	return { seq, ref: formatRef(decisionYear(now, ctx.community.timezone), seq) };
}

export function getDecision(
	reader: Reader,
	decisionId: string,
	options: { db?: Db } = {}
): Decision {
	const audience = requireRead(reader);
	const db = options.db ?? getDb();

	const found = db
		.select()
		.from(decision)
		.where(
			and(
				eq(decision.id, decisionId),
				eq(decision.communityId, communityOf(audience)),
				visibleTo(audience, decision.visibility)
			)
		)
		.get();
	if (!found) error(404, 'Not found');
	return found;
}

/** The permalink's lookup: `/c/{slug}/d/DEC-2026-014`. */
export function getDecisionByRef(reader: Reader, ref: string, options: { db?: Db } = {}): Decision {
	const audience = requireRead(reader);
	const db = options.db ?? getDb();

	const found = db
		.select()
		.from(decision)
		.where(
			and(
				eq(decision.ref, ref),
				eq(decision.communityId, communityOf(audience)),
				visibleTo(audience, decision.visibility)
			)
		)
		.get();
	if (!found) error(404, 'Not found');
	return found;
}

export function listDecisions(reader: Reader, options: { db?: Db } = {}): Decision[] {
	const audience = requireRead(reader);
	const db = options.db ?? getDb();
	return db
		.select()
		.from(decision)
		.where(
			and(eq(decision.communityId, communityOf(audience)), visibleTo(audience, decision.visibility))
		)
		.orderBy(desc(decision.seq))
		.all();
}

/**
 * Record a decision, and everything that follows from it.
 *
 * Nothing in here reaches the network, sends mail, or calls a model: the
 * transaction holds a write lock, and a slow SMTP server must never be able to
 * hold it. Notification work is enqueued by the caller afterwards.
 */
export const DECISION_TYPES = ['constitutional', 'strategic', 'operational'] as const;

/**
 * Who was present, held to the people who could have been.
 *
 * The form offers this community's current members, but a form is only a
 * suggestion: a posted id from another community, or a membership that has
 * ended, would otherwise be written into the register as present — counted in
 * a decision that person had no part in. Refused before anything is written,
 * because a decision recorded with a wrong room is worse than one not yet
 * recorded.
 */
function refuseForeignAttendees(db: Db, ctx: Ctx, attendees: readonly Attendee[]): void {
	const named = [
		...new Set(attendees.map((a) => a.membershipId).filter((id): id is string => !!id))
	];
	if (named.length === 0) return;
	const current = db
		.select({ id: membership.id })
		.from(membership)
		.where(
			and(
				eq(membership.communityId, ctx.community.id),
				inArray(membership.id, named),
				isNull(membership.endedAt)
			)
		)
		.all();
	if (current.length !== named.length) {
		error(400, 'Everyone recorded as present must be a current member of this community.');
	}
}

export function freeze(ctx: Ctx, input: FreezeInput, options: { db?: Db } = {}): Decision {
	requirePermission(ctx, 'decision.freeze');
	requireWritableCommunity(ctx);

	// Checked here because the database will not: drizzle's `text({ enum })` is a
	// TypeScript constraint, and SQLite stores whatever it is handed. A form
	// posting a type nobody defined would otherwise become a decision with a type
	// no screen can render.
	if (!DECISION_TYPES.includes(input.type)) {
		error(400, `A decision is constitutional, strategic or operational.`);
	}
	if (!input.title.trim()) error(400, 'Give the decision a title.');
	if (!input.mechanism.trim()) error(400, 'Record how it was decided.');

	const db = options.db ?? getDb();
	const now = ctx.now();

	// Same key, same person, same form: hand back what already exists rather
	// than burning a second reference number.
	const already = db
		.select()
		.from(decision)
		.where(
			and(
				eq(decision.communityId, ctx.community.id),
				eq(decision.idempotencyKey, input.idempotencyKey)
			)
		)
		.get();
	if (already) return already;

	const thread = db
		.select()
		.from(discussion)
		.where(and(eq(discussion.id, input.discussionId), eq(discussion.communityId, ctx.community.id)))
		.get();
	if (!thread) error(404, 'Not found');

	// Refuses a thread with nothing to record, one already decided, and a
	// proposal already recorded — the guard the idempotency key cannot provide,
	// because two people freezing produce two keys.
	const proposal = proposalToFreeze(ctx, input.discussionId, {
		db,
		proposalPostId: input.proposalPostId
	});

	const standard = activeStandardView(db, ctx);
	if (!standard) error(409, 'This community has not adopted a standard yet.');

	// Until a community has said how it decides, everything it records was
	// decided under a rule it had not agreed. docs/03 §7.
	const provisional = !isArtifactComplete(ctx, DECISION_MATRIX, { db });

	const unresolvedObjections = countUnresolved(db, proposal.id);

	refuseForeignAttendees(db, ctx, input.attendees ?? []);

	return db.transaction((tx) => {
		const target = resolveDefinition(tx as unknown as Db, ctx, thread, standard, input, now);

		const { seq, ref } = allocateRef(tx as unknown as Db, ctx, now);

		const decisionId = newId();
		tx.insert(decision)
			.values({
				id: decisionId,
				communityId: ctx.community.id,
				seq,
				ref,
				title: input.title.trim(),
				type: input.type,
				layer: target.layer,
				mechanism: input.mechanism.trim(),
				threshold: input.threshold?.trim() || null,
				tallyPresent: input.tallyPresent ?? null,
				tallyFor: input.tallyFor ?? null,
				tallyAgainst: input.tallyAgainst ?? null,
				unresolvedObjections,
				rationale: input.rationale?.trim() || null,
				proposalText: proposal.body,
				decidedAt: new Date(now),
				reviewDueAt: input.reviewDueAt ? new Date(input.reviewDueAt) : null,
				source: thread.origin === 'offline' ? 'offline' : 'online',
				provisional,
				status: 'active',
				supersededById: null,
				idempotencyKey: input.idempotencyKey,
				recordedBy: ctx.user.id,
				proposalPostId: proposal.id
			})
			.run();

		for (const attendee of input.attendees ?? []) {
			tx.insert(decisionAttendee)
				.values({
					id: newId(),
					decisionId,
					membershipId: attendee.membershipId ?? null,
					externalName: attendee.externalName ?? null,
					consentedToPublish: attendee.consentedToPublish ?? false
				})
				.run();
		}

		/**
		 * The clauses this answers, **as they were quoted at decision time**.
		 *
		 * Never rewritten by a migration or a standard upgrade: the community
		 * decided about the clause that carried that number in the version they had
		 * adopted. The stable key rides alongside so the application can still
		 * follow the same obligation across versions.
		 */
		for (const clause of target.clauses) {
			tx.insert(decisionClause)
				.values({
					decisionId,
					standardId: standard.row.standardId,
					version: standard.row.version,
					ref: clause.ref,
					clauseKey: clause.key
				})
				.run();
		}

		// Supersede rather than rewrite. The old decision keeps its reference, its
		// text and its tally, and its permalink keeps resolving — it says what was
		// true then, and points at what replaced it.
		const previous = target.definitionRow.adoptedVersionId
			? tx
					.select()
					.from(definitionVersion)
					.where(eq(definitionVersion.id, target.definitionRow.adoptedVersionId))
					.get()
			: undefined;
		if (previous?.decisionId) {
			tx.update(decision)
				.set({ status: 'superseded', supersededById: decisionId })
				.where(eq(decision.id, previous.decisionId))
				.run();
		}

		const [lastVersion] = tx
			.select({ n: sql<number>`coalesce(max(${definitionVersion.n}), 0)` })
			.from(definitionVersion)
			.where(eq(definitionVersion.definitionId, target.definitionRow.id))
			.all();

		const draft = tx
			.select()
			.from(definitionDraft)
			.where(eq(definitionDraft.definitionId, target.definitionRow.id))
			.get();

		const adoptedLint = isCurrentShape(proposal.linterResult) ? proposal.linterResult : null;

		const versionId = newId();
		tx.insert(definitionVersion)
			.values({
				id: versionId,
				definitionId: target.definitionRow.id,
				n: (lastVersion?.n ?? 0) + 1,
				// The proposal exactly as adopted: the register quotes itself.
				body: proposal.body,
				plainLanguage: draft?.plainLanguage ?? null,
				/**
				 * What the linter said about the text being adopted, and the job it
				 * derived — carried from the proposal rather than written as null.
				 *
				 * The `definitions` spec has always required a version to record its
				 * linter result, and this line wrote null, so no version has ever
				 * recorded one: a reader a year later could see that a community
				 * froze over a warning only by re-running the linter against rules
				 * that may since have changed.
				 *
				 * `aiAssisted` stays false, and that is still not the truth — nothing
				 * anywhere records that a draft was written with help, so there is no
				 * flag to carry. Inventing one here would be worse than the gap:
				 * `false` is at least not a claim about a call nobody logged. Closing
				 * it means recording assistance where it happens, which is the AI
				 * surface's work and not this change's.
				 */
				type: adoptedLint?.primaryJob ?? null,
				authorId: proposal.authorId,
				aiAssisted: false,
				aiTask: null,
				linterResult: proposal.linterResult ?? null,
				createdAt: new Date(now),
				adoptedAt: new Date(now),
				decisionId,
				supersedesVersionId: previous?.id ?? null
			})
			.run();

		tx.update(definition)
			.set({
				adoptedVersionId: versionId,
				openProposalId: null,
				provisional,
				reviewDueAt: input.reviewDueAt ? new Date(input.reviewDueAt) : null,
				updatedAt: new Date(now)
			})
			.where(eq(definition.id, target.definitionRow.id))
			.run();

		/**
		 * Two of the seven onboarding milestones, inside the transaction that makes
		 * them true. `docs/00` §12.
		 *
		 * Counted from the adopted definitions rather than kept as a running total:
		 * a counter would have to be right after every supersession, and this is a
		 * question asked once a month by one operator.
		 */
		const adopted = tx
			.select({ id: definition.id })
			.from(definition)
			.where(
				and(eq(definition.communityId, ctx.community.id), isNotNull(definition.adoptedVersionId))
			)
			.all().length;
		reached(tx as unknown as Db, ctx.community.id, 'definition.first', now);
		if (adopted >= 5) reached(tx as unknown as Db, ctx.community.id, 'definition.fifth', now);

		// Coverage is the clause → definition edge readiness counts. This
		// definition's rows are replaced by what was confirmed just now; what any
		// other definition answers is not touched.
		tx.delete(clauseCoverage).where(eq(clauseCoverage.definitionId, target.definitionRow.id)).run();
		for (const clause of target.clauses) {
			tx.insert(clauseCoverage)
				.values({
					communityId: ctx.community.id,
					communityStandardId: standard.row.id,
					clauseKey: clause.key,
					definitionId: target.definitionRow.id
				})
				.run();
		}

		// A proposal freezes once. Set here, inside the transaction, because two
		// people pressing Freeze mint two idempotency keys and the key cannot see
		// them as the same act.
		tx.update(post).set({ frozenDecisionId: decisionId }).where(eq(post.id, proposal.id)).run();

		/**
		 * The thread records what it has decided, and stays open.
		 *
		 * `frozenDecisionId` is the most recent decision this thread produced, not
		 * its last word: the same argument can produce v5 and a second decision
		 * months later, and that decision supersedes this one through
		 * `definition.adoptedVersionId` above — which is why the thread is linked
		 * to the definition here: its next freeze is that definition's next
		 * version, and nobody has to be asked.
		 */
		tx.update(discussion)
			.set({
				status: 'frozen',
				frozenDecisionId: decisionId,
				definitionId: target.definitionRow.id,
				lastActivityAt: new Date(now)
			})
			.where(eq(discussion.id, thread.id))
			.run();

		tx.insert(changeLog)
			.values({
				id: newId(),
				communityId: ctx.community.id,
				at: new Date(now),
				actorId: ctx.user.id,
				kind: 'decision.frozen',
				subjectType: 'decision',
				subjectId: decisionId,
				summary: input.title.trim(),
				payload: {
					ref,
					provisional,
					unresolvedObjections,
					source: thread.origin === 'offline' ? 'offline' : 'online'
				}
			})
			.run();

		// Written inside the transaction, not enqueued after it: a decision that
		// exists and told nobody is one half the community finds out about by
		// accident. These are local rows and cost nothing; mail is the weekly
		// digest, which is a job precisely so it never holds this write lock.
		// Findable in the same transaction that made it exist, for the same reason
		// the notification is written here rather than enqueued: a decision that is
		// unfindable for thirty seconds is one a member concludes did not save.
		// The definition is re-indexed too — it now says something different, and
		// the version it stopped saying must stop being findable by its old text.
		indexDecision(tx as unknown as Db, ctx.community.id, decisionId);
		indexDefinition(tx as unknown as Db, ctx.community.id, target.definitionRow.id);

		notify(tx as unknown as Db, ctx, {
			kind: 'decision.frozen',
			subjectType: 'decision',
			subjectId: decisionId,
			summary: input.title.trim(),
			params: {
				title: input.title.trim(),
				ref
			},
			recipients: activeMemberships(tx as unknown as Db, ctx.community.id)
		});
		// A freeze is the usual reason a claim changes; the check runs straight after,
		// as a job, rather than waiting for the hourly sweep.
		enqueue(
			tx as unknown as Db,
			{ now: ctx.now },
			{
				kind: 'claim-check',
				payload: { communityId: ctx.community.id }
			}
		);

		return tx.select().from(decision).where(eq(decision.id, decisionId)).get()!;
	});
}

type ActiveStandard = NonNullable<ReturnType<typeof activeStandardView>>;

type FreezeTarget = {
	definitionRow: Definition;
	layer: number | null;
	clauses: { key: string; ref: string }[];
};

type FreezeSubject = {
	/** Null for a local definition, which answers no clause. */
	sectionKey: string | null;
	layer: number | null;
	/** What the freeze adopts when nothing has to be asked; null means a new one. */
	settled: Definition | null;
	/** Every definition of the section, when the steward has to choose. */
	existing: Definition[];
	ask: boolean;
};

/**
 * What a freeze of this thread is about, and whether the steward has to say more.
 *
 * A linked thread adopts the next version of its definition. Otherwise it is about
 * the section it names, or the owner of its clause: the first definition of that
 * section, the one draft nobody has adopted yet — or, once something there is
 * adopted, whichever the steward chooses. Read by the form and by the freeze, so
 * what is asked and what is accepted cannot differ.
 */
function freezeSubject(
	db: Db,
	ctx: Ctx,
	thread: Discussion,
	standard: ActiveStandard
): FreezeSubject {
	if (thread.definitionId) {
		const found = db
			.select()
			.from(definition)
			.where(
				and(eq(definition.id, thread.definitionId), eq(definition.communityId, ctx.community.id))
			)
			.get();
		if (!found) error(404, 'Not found');
		return {
			sectionKey: found.sectionKey,
			layer: found.layer ?? layerOf(standard, found.sectionKey),
			settled: found,
			existing: [],
			ask: false
		};
	}

	if (!thread.clauseKey && !thread.sectionKey) {
		error(409, 'This discussion is not about anything that can be decided.');
	}

	const clause = thread.clauseKey
		? (standard.view.clause(thread.clauseKey) ?? standard.view.clauseByRef(thread.clauseKey))
		: undefined;
	if (thread.clauseKey && !clause) {
		error(409, 'That clause is not part of the standard this community adopted.');
	}
	// The section the thread names, else the clause's owner — `sectionOf`, the
	// rule the Path uses to decide which item this thread belongs to.
	const sectionKey = sectionOf(standard.view, thread);
	if (!sectionKey) {
		error(409, 'That clause is not answered by a section, so there is nothing to define.');
	}
	if (!standard.view.section(sectionKey)) {
		error(409, 'That section is not part of the standard this community adopted.');
	}

	const existing = definitionsIn(db, ctx, standard, sectionKey);
	const ask = existing.length > 1 || existing.some((row) => row.adoptedVersionId !== null);
	return {
		sectionKey,
		layer: clause?.layer ?? layerOf(standard, sectionKey),
		settled: ask ? null : (existing[0] ?? null),
		existing: ask ? existing : [],
		ask
	};
}

function definitionsIn(
	db: Db,
	ctx: Ctx,
	standard: ActiveStandard,
	sectionKey: string
): Definition[] {
	return db
		.select()
		.from(definition)
		.where(
			and(
				eq(definition.communityId, ctx.community.id),
				eq(definition.communityStandardId, standard.row.id),
				eq(definition.sectionKey, sectionKey)
			)
		)
		.all();
}

function layerOf(standard: ActiveStandard, sectionKey: string | null): number | null {
	const section = sectionKey ? standard.view.section(sectionKey) : undefined;
	return section ? (standard.view.artifact(section.artifact)?.layer ?? null) : null;
}

/** The adopted version of everything this freeze could continue or sit beside. */
const basisOf = ({ settled, existing }: FreezeSubject): string =>
	(settled ? [settled] : existing)
		.filter((row) => row.adoptedVersionId !== null)
		.map((row) => row.adoptedVersionId)
		.sort()
		.join(' ');

/** The definition this freeze adopts, created if it is a new one, and what it answers. */
function resolveDefinition(
	tx: Db,
	ctx: Ctx,
	thread: Discussion,
	standard: ActiveStandard,
	input: FreezeInput,
	now: number
): FreezeTarget {
	const subject = freezeSubject(tx, ctx, thread, standard);
	const clauses = confirmedClauses(standard, subject.sectionKey, input.answers);

	if (subject.ask && !input.target) {
		error(
			400,
			'This section already has a definition. Choose whether to add another one or to overwrite it.'
		);
	}

	// What the form said this text replaces, and the ticks it started from, were
	// true of these versions. Where one has moved since, recording it would replace
	// a decision nobody looked at, and drop the clauses it answered (D4).
	if (subject.sectionKey && input.basis !== undefined && input.basis !== basisOf(subject)) {
		error(
			400,
			'What is adopted here changed while this form was open. Check what this text replaces and what is ticked, then record it again.'
		);
	}

	let found = subject.settled;
	if (subject.ask && input.target?.kind === 'version') {
		const chosen = input.target.definitionId;
		found = subject.existing.find((row) => row.id === chosen) ?? null;
		// Another section's definition, or another community's: the same answer as
		// for one that does not exist.
		if (!found) error(404, 'Not found');
	}
	if (found) return { definitionRow: found, layer: found.layer ?? subject.layer, clauses };

	const title =
		subject.ask && input.target?.kind === 'new'
			? nameInSection(
					standard.view,
					subject.sectionKey!,
					subject.existing,
					input.target.title,
					ctx.community.locale
				)
			: null;

	const id = newId();
	tx.insert(definition)
		.values({
			id,
			communityId: ctx.community.id,
			scope: 'standard',
			communityStandardId: standard.row.id,
			sectionKey: subject.sectionKey,
			title,
			layer: subject.layer,
			purpose: null,
			attachKind: null,
			attachRcosArtifactKey: null,
			attachCommunityArtifactId: null,
			adoptedVersionId: null,
			openProposalId: null,
			reviewDueAt: null,
			provisional: false,
			createdBy: ctx.user.id,
			createdAt: new Date(now),
			updatedAt: new Date(now)
		})
		.run();
	tx.insert(definitionDraft)
		.values({
			definitionId: id,
			body: '',
			plainLanguage: null,
			type: null,
			editToken: newId(),
			updatedBy: ctx.user.id,
			updatedAt: new Date(now)
		})
		.run();

	return {
		definitionRow: tx.select().from(definition).where(eq(definition.id, id)).get()!,
		layer: subject.layer,
		clauses
	};
}

/**
 * The clauses the steward confirmed, held to the ones this section can answer.
 *
 * Nothing is filled in: a freeze that confirms none is refused where the section
 * has to answer something. A text that answers none of them is a rule of the
 * community's own, which has its own path.
 */
function confirmedClauses(
	standard: ActiveStandard,
	sectionKey: string | null,
	answers: string[] | undefined
): { key: string; ref: string }[] {
	const offered = sectionKey ? answerableClauses(standard.view, sectionKey) : [];
	const ticked = new Set(answers ?? []);
	if ([...ticked].some((key) => !offered.some((clause) => clause.key === key))) {
		error(400, 'That clause is not one this text can answer.');
	}
	if (ticked.size === 0 && offered.some((clause) => clause.normativity === 'MUST')) {
		error(400, 'Tick at least one clause this text answers.');
	}
	return offered
		.filter((clause) => ticked.has(clause.key))
		.map((clause) => ({ key: clause.key, ref: clause.ref }));
}

export type FreezeOptions = {
	/** The section's title: what a first definition is called. */
	section: string;
	clauses: {
		key: string;
		ref: string;
		normativity: Normativity;
		body: string;
		/** Adopted definitions recorded as answering it already. */
		answeredBy: { definitionId: string; name: string }[];
	}[];
	/** Add or overwrite has to be answered. */
	ask: boolean;
	existing: {
		definitionId: string;
		name: string;
		adopted: boolean;
		refs: string[];
		answers: string[];
	}[];
	/** What is ticked before the steward changes anything: the version it continues. */
	answers: string[];
	/** The definition whose next version this is, when that is already settled. */
	continues: string | null;
	/** What this was read from, sent back so a freeze can tell that it has changed. */
	basis: string;
};

/**
 * What the freeze form has to ask about this thread, beyond the decision itself.
 *
 * For whoever may freeze and nobody else: it names every definition of the
 * section, a restricted one included. Null when the thread is about nothing that
 * can be decided, or about a local definition — there is nothing to ask.
 */
export function freezeOptions(
	ctx: Ctx,
	thread: Discussion,
	options: { db?: Db } = {}
): FreezeOptions | null {
	requirePermission(ctx, 'decision.freeze');
	const db = options.db ?? getDb();
	const standard = activeStandardView(db, ctx);
	if (!standard) return null;
	const { view } = standard;
	// A thread about nothing this standard asks: the freeze refuses it, in its
	// own words, and reading the thread must not.
	const named = sectionOf(view, thread);
	if (!thread.definitionId && !(named && view.section(named))) return null;
	const locale = ctx.community.locale;
	const subject = freezeSubject(db, ctx, thread, standard);
	if (!subject.sectionKey) return null;

	const coverage = coverageByDefinition(db, standard.row.id);
	const inSection =
		groupBySection(view, definitionsIn(db, ctx, standard, subject.sectionKey), coverage).get(
			subject.sectionKey
		) ?? [];
	const asked = new Set(subject.existing.map((row) => row.id));

	return {
		section: definitionName(view, { title: null, sectionKey: subject.sectionKey }, locale),
		clauses: answerableClauses(view, subject.sectionKey).map((clause) => ({
			key: clause.key,
			ref: clause.ref,
			normativity: clause.normativity,
			body: view.clauseText(clause, locale).value,
			answeredBy: inSection
				.filter(
					(row) =>
						row.id !== subject.settled?.id &&
						row.adoptedVersionId !== null &&
						coverage.get(row.id)?.has(clause.key)
				)
				.map((row) => ({ definitionId: row.id, name: definitionName(view, row, locale) }))
		})),
		ask: subject.ask,
		existing: inSection
			.filter((row) => asked.has(row.id))
			.map((row) => ({
				definitionId: row.id,
				name: definitionName(view, row, locale),
				adopted: row.adoptedVersionId !== null,
				refs: refsAnswered(view, coverage.get(row.id)),
				answers: [...(coverage.get(row.id) ?? [])]
			})),
		answers: subject.settled ? [...(coverage.get(subject.settled.id) ?? [])] : [],
		continues:
			subject.settled?.adoptedVersionId != null
				? definitionName(view, subject.settled, locale)
				: null,
		basis: basisOf(subject)
	};
}

/**
 * The decision that completed an artifact — what a Ratification Record is rendered
 * from. docs/12, resolved 3 September 2026.
 *
 * It is the decision behind the *last* required clause to be answered: that is
 * the moment the artifact became complete. An optional section adopted later, or
 * a further definition of a section already answered, does not move it. Returns
 * null while it is not.
 */
export function ratificationRecord(
	ctx: Ctx,
	artifactKey: string,
	options: { db?: Db } = {}
): Decision | null {
	requirePermission(ctx, 'community.read');
	const db = options.db ?? getDb();

	const standard = activeStandardView(db, ctx);
	if (!standard) return null;

	const authored = standard.view.requiredSectionsOf(artifactKey).map((s) => s.key);
	if (authored.length === 0) return null;

	// Incomplete artifacts have no ratification record, because they were never
	// ratified.
	const answers = sectionAnswers(db, standard);
	if (!authored.every((key) => answers.get(key)?.answered)) return null;

	// Restricted to *this artifact's* sections. Read across the whole community
	// standard, the latest adoption is whichever section anyone answered most
	// recently — so a finished Governance Charter would cite the Treasury
	// decision that happened to come after it.
	const adopted = db
		.select({ id: definition.id, sectionKey: definition.sectionKey, decision })
		.from(definition)
		.innerJoin(definitionVersion, eq(definitionVersion.id, definition.adoptedVersionId))
		.innerJoin(decision, eq(decision.id, definitionVersion.decisionId))
		.where(
			and(
				eq(definition.communityStandardId, standard.row.id),
				inArray(definition.sectionKey, authored)
			)
		)
		.all();
	const coverage = coverageByDefinition(db, standard.row.id);

	/**
	 * A clause was settled by the first definition to answer it, so one added
	 * later does not move the moment. By register number rather than by time: two
	 * decisions recorded in one minute still have an order.
	 */
	const first = (rows: typeof adopted) =>
		rows.map((row) => row.decision).sort((a, b) => a.seq - b.seq)[0];
	const settling = authored.flatMap((sectionKey) => {
		const inSection = adopted.filter((row) => row.sectionKey === sectionKey);
		const { countable } = answers.get(sectionKey)!;
		return countable.length === 0
			? [first(inSection)]
			: countable.map((clause) =>
					first(inSection.filter((row) => coverage.get(row.id)?.has(clause.key)))
				);
	});

	return (
		settling
			.filter((found): found is Decision => found !== undefined)
			.sort((a, b) => b.seq - a.seq)[0] ?? null
	);
}

/**
 * Everything still awaiting ratification.
 *
 * Once a community adopts its Decision Matrix, the decisions it took before that
 * were taken under a rule it had not yet agreed. This lists them; ratifying one
 * is a new decision that references it, and never a rewrite of history.
 */
export function awaitingRatification(ctx: Ctx, options: { db?: Db } = {}): Decision[] {
	requirePermission(ctx, 'community.read');
	const db = options.db ?? getDb();

	if (!isArtifactComplete(ctx, DECISION_MATRIX, { db })) return [];

	return db
		.select()
		.from(decision)
		.where(and(eq(decision.communityId, ctx.community.id), eq(decision.provisional, true)))
		.orderBy(decision.seq)
		.all();
}

export type DecisionDetail = {
	decision: Decision;
	clauses: { standardId: string; version: string; ref: string; clauseKey: string }[];
	attendees: { name: string | null; consentedToPublish: boolean }[];
	supersededBy: string | null;
	supersedes: string | null;
};

/** One decision, with everything a reader a year later needs around it. */
export function decisionDetail(ctx: Ctx, ref: string, options: { db?: Db } = {}): DecisionDetail {
	const db = options.db ?? getDb();
	const found = getDecisionByRef(ctx, ref, options);

	const replacement = found.supersededById
		? (db.select().from(decision).where(eq(decision.id, found.supersededById)).get() ?? null)
		: null;
	const replaced =
		db
			.select()
			.from(decision)
			.where(and(eq(decision.communityId, ctx.community.id), eq(decision.supersededById, found.id)))
			.get() ?? null;

	return {
		decision: found,
		clauses: db.select().from(decisionClause).where(eq(decisionClause.decisionId, found.id)).all(),
		// Only the people who agreed to be named are named; the rest are a count.
		attendees: db
			.select()
			.from(decisionAttendee)
			.where(eq(decisionAttendee.decisionId, found.id))
			.all()
			.map((row) => ({
				name: row.consentedToPublish ? row.externalName : null,
				consentedToPublish: row.consentedToPublish
			})),
		supersededBy: replacement?.ref ?? null,
		supersedes: replaced?.ref ?? null
	};
}

/**
 * Reverse lookup: find a decision by what it says, not by its number.
 *
 * A member a year later remembers the question — "can we spend €800 on the water
 * pump?" — and not `DEC-2026-014`. So the search reads the adopted text and the
 * title, which is where the answer actually lives.
 *
 * Delegated to the search seam rather than scanning the table. The substring
 * scan this replaces had the failure that makes substring search feel broken:
 * "spending" did not match "spend", and a member who typed the question the way
 * they would say it got nothing. Ranking comes back with the hits, so the
 * register lists the closest answer first rather than the most recent.
 */
export function searchDecisions(
	reader: Reader,
	query: string,
	options: { db?: Db } = {}
): Decision[] {
	const audience = requireRead(reader);
	const db = options.db ?? getDb();
	if (!query.trim()) return listDecisions(reader, options);

	const hits = getSearchIndex(db).query(communityOf(audience), query, {
		kinds: ['decision'],
		levels: visibleLevels(audience)
	});
	if (hits.length === 0) return [];

	const rows = db
		.select()
		.from(decision)
		.where(
			and(
				eq(decision.communityId, communityOf(audience)),
				visibleTo(audience, decision.visibility),
				inArray(
					decision.id,
					hits.map((hit) => hit.subjectId)
				)
			)
		)
		.all();

	// Back into the engine's order: `in (…)` returns rows in whatever order the
	// query planner likes, and the ranking is the reason to have asked.
	const byId = new Map(rows.map((row) => [row.id, row]));
	return hits.map((hit) => byId.get(hit.subjectId)).filter((row): row is Decision => Boolean(row));
}

registerTenantService({ name: 'decisions.get', subject: 'decision', call: getDecision });
registerTenantService({ name: 'decisions.byRef', subject: 'decisionRef', call: getDecisionByRef });
registerTenantService({ name: 'decisions.detail', subject: 'decisionRef', call: decisionDetail });
