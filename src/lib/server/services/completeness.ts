import { and, desc, eq, isNotNull } from 'drizzle-orm';
import type { Ctx } from '../auth/guard.js';
import { getDb, type Db } from '../db/index.js';
import { communityStandard } from '../db/schema/tenancy.js';
import { getStandard, type StandardView } from '../standard/index.js';
import { definition } from '../db/schema/definitions.js';
import { discussion, type Discussion } from '../db/schema/discussions.js';
import { openWork, sectionAnswers, type ClauseAnswers } from './section-definitions.js';

/**
 * Which artifacts a community has finished. docs/03-data-model.md §3b.
 *
 * The rule the whole phase turns on: **completeness counts only required
 * authored sections.** Of RCOS-Core 0.1's 118 sections, 94 are authored; the
 * other 24 are Ratification Records the platform fills, a generated summary
 * table, and specimen entries that recur per event. Counting them would put 24
 * pieces of busywork between a community and compliance, and would make an
 * artifact incomplete for want of text nobody is ever asked to write. One
 * authored section is optional (the Purpose Charter's Non-Goals): written if
 * the community wants to, never counted, for the same reason.
 *
 * Local definitions are outside this arithmetic entirely — they can neither
 * complete an artifact nor block one (§3a).
 */

export type ArtifactProgress = {
	artifactKey: string;
	/** Required authored sections — the denominator. Optional sections are not in it. */
	authored: number;
	/** Of those, the ones whose every required clause is answered. */
	answered: number;
	complete: boolean;
	/** The required authored sections not answered yet, partly answered ones included. */
	missing: string[];
};

/** The community's active standard row, and the loaded content behind it. */
export function activeStandardView(
	db: Db,
	ctx: Ctx
): { row: typeof communityStandard.$inferSelect; view: StandardView } | null {
	return standardViewFor(db, ctx.community.id);
}

/**
 * The same, for the callers that have a community id and no request.
 *
 * Indexing runs inside a transaction started by a service that already checked
 * the permission, and a background rebuild has no `Ctx` at all — neither has a
 * request to borrow one from, and inventing a `Ctx` to satisfy a signature is
 * how a permission check ends up bypassed by something that looked like one.
 */
export function standardViewFor(
	db: Db,
	communityId: string
): { row: typeof communityStandard.$inferSelect; view: StandardView } | null {
	const row = db
		.select()
		.from(communityStandard)
		.where(
			and(eq(communityStandard.communityId, communityId), eq(communityStandard.status, 'active'))
		)
		.get();
	if (!row) return null;
	return { row, view: getStandard(row.standardId, row.version) };
}

/**
 * The section a thread answers: the one it names, else its clause's owner.
 *
 * The one rule the Path, the freeze and the discussion page all use to get from
 * a thread to a section, so they cannot disagree about which item a thread
 * belongs to. A thread opened before `section_key` existed names only a clause,
 * and the fallback is exactly how it was resolved then.
 */
export function sectionOf(
	view: StandardView,
	thread: { sectionKey: string | null; clauseKey: string | null }
): string | null {
	if (thread.sectionKey) return thread.sectionKey;
	if (!thread.clauseKey) return null;
	return (view.clause(thread.clauseKey) ?? view.clauseByRef(thread.clauseKey))?.owner ?? null;
}

/**
 * Section keys this community has answered: every countable clause the section
 * owns is answered by an adopted definition. `sectionAnswers` holds the rule and
 * what is still open.
 */
export function answeredSections(db: Db, communityStandardId: string): Set<string> {
	const row = db
		.select()
		.from(communityStandard)
		.where(eq(communityStandard.id, communityStandardId))
		.get();
	if (!row) return new Set();
	return answeredIn(sectionAnswers(db, { row, view: getStandard(row.standardId, row.version) }));
}

/** The same set, for a caller that already holds what each section has. */
export const answeredIn = (answers: ReadonlyMap<string, ClauseAnswers>): Set<string> =>
	new Set([...answers].filter(([, entry]) => entry.answered).map(([key]) => key));

/**
 * The open discussions about what each section still has to decide, the latest
 * activity first. Through `sectionOf`, the rule the freeze uses: keyed by clause, a
 * thread on a clause two sections reference (Voluntary and Forced Exit both name
 * 3.6.1) would be offered as either's, and one for a section owning no clause
 * could never be found. The Path and the artifact page both offer these.
 */
export function openWorkBySection(
	db: Db,
	communityId: string,
	view: StandardView,
	answers: ReadonlyMap<string, ClauseAnswers>
): Map<string, Discussion[]> {
	// A thread opened on a definition names that and no section.
	const sectionOfDefinition = new Map(
		db
			.select({ id: definition.id, sectionKey: definition.sectionKey })
			.from(definition)
			.where(and(eq(definition.communityId, communityId), isNotNull(definition.sectionKey)))
			.all()
			.map((row) => [row.id, row.sectionKey])
	);
	return openWork(
		db
			.select()
			.from(discussion)
			.where(and(eq(discussion.communityId, communityId), eq(discussion.status, 'open')))
			.orderBy(desc(discussion.lastActivityAt))
			.all(),
		(thread) =>
			(thread.definitionId && sectionOfDefinition.get(thread.definitionId)) ||
			sectionOf(view, thread),
		answers
	);
}

export function artifactProgress(
	ctx: Ctx,
	artifactKey: string,
	options: { db?: Db } = {}
): ArtifactProgress {
	const db = options.db ?? getDb();
	const standard = activeStandardView(db, ctx);
	if (!standard) {
		return { artifactKey, authored: 0, answered: 0, complete: false, missing: [] };
	}

	return progressOf(standard, artifactKey, answeredSections(db, standard.row.id));
}

/**
 * The arithmetic, given a set somebody has already read.
 *
 * Exported because `compliance()` is deliberately about **core** and not about
 * whichever standard `activeStandardView` happens to return — so it resolves its
 * own standard and hands it here, rather than calling a helper that would go
 * looking for one.
 */
export function progressOf(
	standard: NonNullable<ReturnType<typeof activeStandardView>>,
	artifactKey: string,
	answered: Set<string>
): ArtifactProgress {
	const authored = standard.view.requiredSectionsOf(artifactKey);
	const missing = authored.filter((section) => !answered.has(section.key)).map((s) => s.key);

	return {
		artifactKey,
		authored: authored.length,
		answered: authored.length - missing.length,
		// An artifact with nothing to write is not "complete"; it is a content bug
		// the standard checker already refuses, and reporting it as done here
		// would hide it.
		complete: authored.length > 0 && missing.length === 0,
		missing
	};
}

export function isArtifactComplete(
	ctx: Ctx,
	artifactKey: string,
	options: { db?: Db } = {}
): boolean {
	return artifactProgress(ctx, artifactKey, options).complete;
}

/** Every mandatory artifact still unfinished. The outward claim reads this. */
export function incompleteMandatoryArtifacts(
	ctx: Ctx,
	options: { db?: Db } = {}
): ArtifactProgress[] {
	const db = options.db ?? getDb();
	const standard = activeStandardView(db, ctx);
	if (!standard) return [];

	// One query, not one per artifact: `artifactProgress` would re-read the same
	// answered set and re-resolve the same standard twenty-one times, on every
	// page in the application, because the shell shows the count.
	const answered = answeredSections(db, standard.row.id);
	return standard.view
		.mandatoryArtifacts()
		.map((artifact) => progressOf(standard, artifact.key, answered))
		.filter((progress) => !progress.complete);
}

/**
 * The artifact whose adoption makes freezes final rather than provisional.
 *
 * docs/03-data-model.md §7: until a community has said how it decides, every
 * decision it records is provisional — it was taken under a rule that had not
 * been agreed yet.
 */
export const DECISION_MATRIX = 'decision-matrix';
