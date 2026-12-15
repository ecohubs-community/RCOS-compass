import { and, count, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { ctxCan, requirePermission, type Ctx } from '../auth/guard.js';
import { getDb, type Db } from '../db/index.js';
import { decision } from '../db/schema/decisions.js';
import { definition, definitionVersion, localDefinitionTouch } from '../db/schema/definitions.js';
import { consentRound, discussion, post } from '../db/schema/discussions.js';
import { user } from '../db/schema/auth.js';
import { membership } from '../db/schema/tenancy.js';
import { evidence } from '../db/schema/documents.js';
import { definitionStatus, type DerivedStatus } from '../../shared/definition-status.js';
import type { StandardView } from '../standard/index.js';
import { activeStandardView, sectionOf } from './completeness.js';
import { definitionsBySection, getDefinition } from './definitions.js';
import { claimQuote, partsOf } from './evidence-parts.js';
import { personLabel } from './person.js';
import { compareRefs, questionFor } from './requirement.js';
import {
	concernsDefinition,
	coverageByDefinition,
	definitionName,
	refsAnswered,
	sectionAnswers
} from './section-definitions.js';

/**
 * How a community got to a rule: the reads behind the definition page's
 * "How we got here" column (UI spec §4.3 — "provenance is never more than one
 * glance away from the rule itself").
 *
 * Each read is tested on its own so the column cannot drift from the register.
 * Every one starts from `getDefinition`, which answers 404 for another
 * community's definition and for a restricted one the reader may not see, so
 * none of them can be a way around visibility (`provenance-ui` D14).
 */

/** Discussions about a definition: opened on it, or answering its section. */
export type DefinitionDiscussion = {
	id: string;
	title: string;
	status: string;
	openedAt: number;
	lastActivityAt: number;
	messages: number;
	/** Linked to this definition, so a freeze here is its next version. */
	linked: boolean;
	/** The version on the table, when there is one. */
	currentVersion: number | null;
	/** A consent round is open on that version. */
	openRound: boolean;
};

/**
 * `concernsDefinition` decides: a linked thread belongs to the definition it is
 * linked to; one opened on a section or a clause is about the definitions there
 * that its question touches (`definitions-answer-clauses` D5).
 */
export function discussionsForDefinition(
	ctx: Ctx,
	definitionId: string,
	options: { db?: Db } = {}
): DefinitionDiscussion[] {
	const db = options.db ?? getDb();
	const found = getDefinition(ctx, definitionId, { db });
	const standard = activeStandardView(db, ctx);
	const covered = standard ? coverageByDefinition(db, standard.row.id).get(found.id) : undefined;

	const threads = db
		.select()
		.from(discussion)
		.where(eq(discussion.communityId, ctx.community.id))
		.all()
		.filter((thread) =>
			standard
				? concernsDefinition(
						standard.view,
						thread,
						sectionOf(standard.view, thread),
						found,
						covered
					)
				: thread.definitionId === found.id
		);
	if (threads.length === 0) return [];

	const messages = new Map(
		db
			.select({ discussionId: post.discussionId, n: count() })
			.from(post)
			.where(
				and(
					inArray(
						post.discussionId,
						threads.map((thread) => thread.id)
					),
					eq(post.kind, 'message')
				)
			)
			.groupBy(post.discussionId)
			.all()
			.map((row) => [row.discussionId, row.n])
	);

	const currentIds = threads
		.map((thread) => thread.currentProposalPostId)
		.filter((id): id is string => id !== null);
	const versions = new Map(
		currentIds.length === 0
			? []
			: db
					.select({ id: post.id, n: post.proposalVersion })
					.from(post)
					.where(inArray(post.id, currentIds))
					.all()
					.map((row) => [row.id, row.n])
	);
	const rounds = new Set(
		currentIds.length === 0
			? []
			: db
					.select({ proposalPostId: consentRound.proposalPostId })
					.from(consentRound)
					.where(
						and(inArray(consentRound.proposalPostId, currentIds), eq(consentRound.status, 'open'))
					)
					.all()
					.map((row) => row.proposalPostId)
	);

	return threads
		.map((thread) => ({
			id: thread.id,
			title: thread.title,
			linked: thread.definitionId === found.id,
			status: thread.status,
			openedAt: thread.openedAt.getTime(),
			lastActivityAt: thread.lastActivityAt.getTime(),
			messages: messages.get(thread.id) ?? 0,
			currentVersion: thread.currentProposalPostId
				? (versions.get(thread.currentProposalPostId) ?? null)
				: null,
			openRound: thread.currentProposalPostId ? rounds.has(thread.currentProposalPostId) : false
		}))
		.sort((a, b) => b.lastActivityAt - a.lastActivityAt);
}

/** The decision behind a version, as the column shows it. */
export type VersionDecision = {
	ref: string;
	title: string;
	mechanism: string;
	threshold: string | null;
	tallyPresent: number | null;
	tallyFor: number | null;
	tallyAgainst: number | null;
	unresolvedObjections: number;
	decidedAt: number;
	reviewDueAt: number | null;
	provisional: boolean;
};

export type DefinitionVersionRow = {
	n: number;
	adoptedAt: number | null;
	current: boolean;
	decision: VersionDecision | null;
};

/** Every adopted version, newest first, each with the decision that adopted it. */
export function definitionVersions(
	ctx: Ctx,
	definitionId: string,
	options: { db?: Db } = {}
): DefinitionVersionRow[] {
	const db = options.db ?? getDb();
	const found = getDefinition(ctx, definitionId, { db });

	return db
		.select({ version: definitionVersion, decision })
		.from(definitionVersion)
		.leftJoin(
			decision,
			and(eq(decision.id, definitionVersion.decisionId), eq(decision.communityId, ctx.community.id))
		)
		.where(
			and(eq(definitionVersion.definitionId, found.id), isNotNull(definitionVersion.adoptedAt))
		)
		.orderBy(desc(definitionVersion.n))
		.all()
		.map(({ version, decision: d }) => ({
			n: version.n,
			adoptedAt: version.adoptedAt?.getTime() ?? null,
			current: version.id === found.adoptedVersionId,
			decision: d && {
				ref: d.ref,
				title: d.title,
				mechanism: d.mechanism,
				threshold: d.threshold,
				tallyPresent: d.tallyPresent,
				tallyFor: d.tallyFor,
				tallyAgainst: d.tallyAgainst,
				unresolvedObjections: d.unresolvedObjections,
				decidedAt: d.decidedAt.getTime(),
				reviewDueAt: d.reviewDueAt?.getTime() ?? null,
				provisional: d.provisional
			}
		}));
}

/** A neighbour in the standard, and whether this community has written it. */
export type RelatedDefinition = {
	sectionKey: string;
	title: string;
	question: string;
	/** The section's first owned clause ref, for the "not written yet" link. */
	ref: string | null;
	definitionId: string | null;
	adopted: boolean;
	/** What it is called, where the section has several to tell apart. */
	name: string | null;
	/** Why it is related: it cites this one, this one cites it, or one waits on the other. */
	why: 'cites' | 'cited' | 'depends';
};

/**
 * Related definitions, from the standard's own references (`provenance-ui` D3):
 * sections that cite a clause this one owns, owners of clauses this one only
 * cites, and the Path's `dependsOn` in both directions. For a local definition,
 * the owners of the clauses it says it touches. Each resolved to this
 * community's definitions when there are any the reader may see — one entry each.
 */
export function relatedDefinitions(
	ctx: Ctx,
	definitionId: string,
	options: { db?: Db } = {}
): RelatedDefinition[] {
	const db = options.db ?? getDb();
	const found = getDefinition(ctx, definitionId, { db });
	const standard = activeStandardView(db, ctx);
	if (!standard) return [];
	const { view } = standard;

	const related = new Map<string, RelatedDefinition['why']>();
	const add = (key: string | null | undefined, why: RelatedDefinition['why']) => {
		if (key && key !== found.sectionKey && !related.has(key)) related.set(key, why);
	};

	if (found.sectionKey) {
		const section = view.section(found.sectionKey);
		for (const clause of view.clauses.filter((c) => c.owner === found.sectionKey))
			for (const citing of clause.referencedBy) add(citing, 'cites');
		for (const ref of section?.clauseRefs ?? []) add(view.clauseByRef(ref)?.owner, 'cited');
		for (const dependency of view.annotation(found.sectionKey)?.dependsOn ?? [])
			add(dependency, 'depends');
		for (const key of view.annotatedSectionKeys)
			if (view.annotation(key)?.dependsOn.includes(found.sectionKey)) add(key, 'depends');
	} else {
		for (const touch of db
			.select()
			.from(localDefinitionTouch)
			.where(eq(localDefinitionTouch.definitionId, found.id))
			.all())
			add(view.clause(touch.clauseKey)?.owner, 'cited');
	}

	const keys = [...related.keys()].filter((key) => view.section(key)?.disposition === 'authored');
	if (keys.length === 0) return [];
	const answering = definitionsBySection(ctx, { db });

	return keys.flatMap((key) => {
		const section = view.section(key)!;
		const rows = answering.get(key) ?? [];
		return (rows.length > 0 ? rows : [null]).map((row) => ({
			sectionKey: key,
			title: view.localise(section.i18n, ctx.community.locale).value.title,
			question: questionFor(view, key, ctx.community.locale),
			ref: ownedRefs(view, key)[0] ?? null,
			definitionId: row?.id ?? null,
			adopted: row?.adoptedVersionId != null,
			name: row?.title ?? null,
			why: related.get(key)!
		}));
	});
}

/** The other definitions of the same section that the reader may see, and what each answers. */
export function sectionNeighbours(
	ctx: Ctx,
	definitionId: string,
	options: { db?: Db } = {}
): { definitionId: string; title: string; refs: string[]; adopted: boolean }[] {
	const db = options.db ?? getDb();
	const found = getDefinition(ctx, definitionId, { db });
	const standard = activeStandardView(db, ctx);
	if (!standard || !found.sectionKey) return [];
	const coverage = coverageByDefinition(db, standard.row.id);
	return (definitionsBySection(ctx, { db }).get(found.sectionKey) ?? [])
		.filter((row) => row.id !== found.id)
		.map((row) => ({
			definitionId: row.id,
			title: definitionName(standard.view, row, ctx.community.locale),
			refs: refsAnswered(standard.view, coverage.get(row.id)),
			adopted: row.adoptedVersionId !== null
		}));
}

/** Confirmed evidence for the clauses a definition's section owns. Stale evidence is not shown. */
export type DefinitionEvidence = {
	id: string;
	quote: string;
	documentId: string | null;
	passageId: string | null;
	clauseRef: string;
	confirmedAt: number | null;
};

export function evidenceForDefinition(
	ctx: Ctx,
	definitionId: string,
	options: { db?: Db } = {}
): DefinitionEvidence[] {
	const db = options.db ?? getDb();
	const found = getDefinition(ctx, definitionId, { db });
	const standard = activeStandardView(db, ctx);
	if (!standard || !found.sectionKey) return [];
	const clauses = standard.view.clauses.filter((clause) => clause.owner === found.sectionKey);
	if (clauses.length === 0) return [];
	const refOf = new Map(clauses.map((clause) => [clause.key, clause.ref]));

	const rows = db
		.select()
		.from(evidence)
		.where(
			and(
				eq(evidence.communityId, ctx.community.id),
				eq(evidence.communityStandardId, standard.row.id),
				eq(evidence.state, 'confirmed'),
				inArray(
					evidence.clauseKey,
					clauses.map((clause) => clause.key)
				)
			)
		)
		.all();
	const parts = partsOf(
		db,
		rows.map((row) => row.id)
	);
	return rows
		.map((row) => ({
			id: row.id,
			quote: claimQuote(row, parts.get(row.id)),
			documentId: row.documentId,
			passageId: row.passageId,
			clauseRef: refOf.get(row.clauseKey)!,
			confirmedAt: row.confirmedAt?.getTime() ?? null
		}))
		.sort((a, b) => compareRefs(a.clauseRef, b.clauseRef));
}

export type SectionStatus = DerivedStatus & {
	/**
	 * A definition is adopted here and a required clause is still open. No status
	 * word is true of that — not "adopted", not "drafting" — so a surface says how
	 * many clauses are answered instead of drawing a chip.
	 */
	partly: { answered: number; countable: number; open: string[] } | null;
};

export type SectionStatuses = {
	sections: Map<string, SectionStatus>;
	definitions: Map<string, DerivedStatus>;
};

/**
 * Derived status for every section and every definition in one — the Standard
 * browser's 94 rows, the index's every row — in a fixed number of queries, never
 * one per definition (`provenance-ui` D14).
 *
 * The same rule twice (`definitions-answer-clauses` D7): a definition by its own
 * threads, and a section by all of them, where "adopted" means answered.
 */
export function standardStatuses(ctx: Ctx, options: { db?: Db } = {}): SectionStatuses {
	requirePermission(ctx, 'community.read');
	const db = options.db ?? getDb();
	const standard = activeStandardView(db, ctx);
	const out: SectionStatuses = { sections: new Map(), definitions: new Map() };
	if (!standard) return out;
	const { view } = standard;
	const now = ctx.now();

	const definitions = db
		.select()
		.from(definition)
		.where(
			and(
				eq(definition.communityId, ctx.community.id),
				eq(definition.communityStandardId, standard.row.id)
			)
		)
		.all();
	const open = db
		.select()
		.from(discussion)
		.where(and(eq(discussion.communityId, ctx.community.id), eq(discussion.status, 'open')))
		.all();
	const openRounds = new Set(
		db
			.select({ proposalPostId: consentRound.proposalPostId })
			.from(consentRound)
			.where(and(eq(consentRound.communityId, ctx.community.id), eq(consentRound.status, 'open')))
			.all()
			.map((row) => row.proposalPostId)
	);
	const coverage = coverageByDefinition(db, standard.row.id);
	const answers = sectionAnswers(db, standard);

	const byId = new Map(definitions.map((row) => [row.id, row]));
	const threads = open.map((thread) => ({
		thread,
		sectionKey: thread.definitionId
			? (byId.get(thread.definitionId)?.sectionKey ?? null)
			: sectionOf(view, thread),
		round: thread.currentProposalPostId !== null && openRounds.has(thread.currentProposalPostId)
	}));
	const work = (concerning: typeof threads) => ({
		openDiscussion: concerning.length > 0,
		openRound: concerning.some((entry) => entry.round)
	});

	for (const row of definitions) {
		out.definitions.set(
			row.id,
			definitionStatus(
				{
					exists: true,
					adopted: row.adoptedVersionId !== null,
					reviewDueAt: row.reviewDueAt?.getTime() ?? null,
					...work(
						threads.filter((entry) =>
							concernsDefinition(view, entry.thread, entry.sectionKey, row, coverage.get(row.id))
						)
					)
				},
				now
			)
		);
	}

	for (const [sectionKey, { countable, open: unanswered, adopted, answered }] of answers) {
		const rows = definitions.filter((row) => row.sectionKey === sectionKey);
		// The first review that falls due is the section's: one rule past its date
		// is a section somebody has to look at again.
		const due = rows
			.filter((row) => row.adoptedVersionId !== null && row.reviewDueAt !== null)
			.map((row) => row.reviewDueAt!.getTime());
		out.sections.set(sectionKey, {
			...definitionStatus(
				{
					exists: rows.length > 0,
					adopted: answered,
					reviewDueAt: due.length > 0 ? Math.min(...due) : null,
					...work(threads.filter((entry) => entry.sectionKey === sectionKey))
				},
				now
			),
			partly:
				adopted && !answered
					? {
							answered: countable.length - unanswered.length,
							countable: countable.length,
							open: unanswered.map((clause) => clause.ref)
						}
					: null
		});
	}
	return out;
}

function ownedRefs(view: StandardView, sectionKey: string): string[] {
	return view.clauses
		.filter((clause) => clause.owner === sectionKey)
		.map((clause) => clause.ref)
		.sort(compareRefs);
}

/** What a local definition's page shows where a standard one shows the requirement. */
export type LocalContext = {
	purpose: string | null;
	/** Who asked for it, named as every surface names people (docs/03 §10). */
	askedBy: string | null;
	/** When v1 was adopted; null while nothing is. */
	writtenDown: number | null;
	/** Clauses it says it touches, which it satisfies none of. */
	touches: { ref: string; owned: false }[];
	/** The community's adopted definitions in the same layer, for context (docs/03 §3a.1). */
	sameLayer: { definitionId: string; title: string }[];
	/** Not world-visible: kept out of the public index. */
	internal: boolean;
};

/**
 * "Why we made this rule" (docs/03 §3a.1, review log #88): a local definition
 * answers no clause, so its left column says why it exists instead of being
 * absent. Null for a standard definition.
 */
export function localDefinitionContext(
	ctx: Ctx,
	definitionId: string,
	options: { db?: Db } = {}
): LocalContext | null {
	const db = options.db ?? getDb();
	const found = getDefinition(ctx, definitionId, { db });
	if (found.scope !== 'local') return null;
	const standard = activeStandardView(db, ctx);

	const asker = found.createdBy
		? db
				.select({
					name: user.name,
					erasedAt: user.erasedAt,
					displayName: membership.displayName,
					seq: membership.seq
				})
				.from(user)
				.leftJoin(
					membership,
					and(eq(membership.userId, user.id), eq(membership.communityId, ctx.community.id))
				)
				.where(eq(user.id, found.createdBy))
				.get()
		: undefined;

	const first = db
		.select({ adoptedAt: definitionVersion.adoptedAt })
		.from(definitionVersion)
		.where(and(eq(definitionVersion.definitionId, found.id), eq(definitionVersion.n, 1)))
		.get();

	const touches = db
		.select()
		.from(localDefinitionTouch)
		.where(eq(localDefinitionTouch.definitionId, found.id))
		.all()
		.map((row) => standard?.view.clause(row.clauseKey)?.ref)
		.filter((ref): ref is string => ref !== undefined)
		.sort(compareRefs)
		.map((ref) => ({ ref, owned: false as const }));

	const sameLayer =
		standard && found.layer !== null
			? db
					.select()
					.from(definition)
					.where(
						and(
							eq(definition.communityId, ctx.community.id),
							eq(definition.communityStandardId, standard.row.id),
							isNotNull(definition.adoptedVersionId)
						)
					)
					.all()
					.filter(
						(row) =>
							row.sectionKey !== null &&
							standard.view.artifact(standard.view.section(row.sectionKey)?.artifact ?? '')
								?.layer === found.layer &&
							(row.visibility !== 'restricted' || ctxCan(ctx, 'exception.read'))
					)
					.map((row) => ({
						definitionId: row.id,
						title: definitionName(standard.view, row, ctx.community.locale)
					}))
			: [];

	return {
		purpose: found.purpose,
		askedBy: asker
			? personLabel({
					erasedAt: asker.erasedAt ?? null,
					name: asker.name,
					displayName: asker.displayName,
					seq: asker.seq
				})
			: null,
		writtenDown: first?.adoptedAt?.getTime() ?? null,
		touches,
		sameLayer,
		internal: found.visibility !== 'world'
	};
}
