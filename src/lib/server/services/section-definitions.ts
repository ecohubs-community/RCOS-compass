import { error } from '@sveltejs/kit';
import { and, eq, isNotNull } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { clauseCoverage, definition, type Definition } from '../db/schema/definitions.js';
import type { Clause, Locale, StandardView } from '../standard/index.js';
import { compareRefs } from './requirement.js';

/**
 * A section can hold several definitions, and a clause can be answered by more
 * than one of them (`openspec/changes/definitions-answer-clauses`).
 *
 * What every surface needs to say so — what a definition is called, which clauses
 * it answers, which discussions are about it — is here once, so the index, the
 * artifact page and the public page cannot each work it out differently.
 */

type Named = Pick<Definition, 'title' | 'sectionKey'>;

/** The section's title, else its key: what a section is called when nothing in it is. */
function sectionTitle(view: StandardView | null, sectionKey: string | null, locale: Locale) {
	const section = sectionKey ? view?.section(sectionKey) : undefined;
	return section ? (view!.localise(section.i18n, locale).value.title ?? sectionKey!) : sectionKey;
}

/**
 * What this definition is called: its own name, else the section's title.
 *
 * Only for a reader who may read the definition. A name is the community's own
 * words; `publicName` is for a list that shows a restricted definition exists.
 */
export function definitionName(view: StandardView | null, row: Named, locale: Locale): string {
	return row.title?.trim() || sectionTitle(view, row.sectionKey, locale) || 'Untitled';
}

/**
 * The same, safe to show to a reader who may not read the definition: a
 * restricted one goes by its section's title, which is the standard's and public —
 * or, for a rule of the community's own, by nothing but what it is.
 */
export function publicName(
	view: StandardView | null,
	row: Named & Pick<Definition, 'visibility'>,
	locale: Locale
): string {
	if (row.visibility !== 'restricted') return definitionName(view, row, locale);
	return sectionTitle(view, row.sectionKey, locale) ?? 'A restricted rule';
}

/**
 * A name for a further definition of a section, or a refusal that says why.
 *
 * Different from the section's title and from every name already in the section,
 * ignoring case: two rules a reader cannot tell apart by name are two rules they
 * will quote as one. The indexes hold the exact match; this holds the rest.
 */
export function nameInSection(
	view: StandardView,
	sectionKey: string,
	existing: Named[],
	proposed: string,
	locale: Locale
): string {
	const name = proposed.trim();
	if (!name) error(400, 'Give this definition a name, so it can be told apart.');
	const same = (other: string | null) =>
		other !== null && other.trim().toLocaleLowerCase() === name.toLocaleLowerCase();
	if (
		same(sectionTitle(view, sectionKey, locale)) ||
		existing.some((row) => same(definitionName(view, row, locale)))
	) {
		error(400, `This section already uses the name “${name}”. Give this definition another one.`);
	}
	return name;
}

/**
 * The clauses a text in this section can be recorded as answering, in the
 * standard's order: everything the section owns that a definition can answer.
 * MAY clauses are offered and move no number; INFORMATIVE ones ask for nothing.
 */
export function answerableClauses(view: StandardView, sectionKey: string): Clause[] {
	return view.clauses
		.filter((clause) => clause.owner === sectionKey && isAnswerable(clause))
		.sort((a, b) => compareRefs(a.ref, b.ref));
}

/** Can a text be recorded as answering it at all? */
export const isAnswerable = (clause: Clause): boolean =>
	clause.owner !== null &&
	clause.disposition === 'defined_by_section' &&
	clause.normativity !== 'INFORMATIVE';

/** Clause keys by the definition recorded as answering them, adopted or not. */
export function coverageByDefinition(
	db: Db,
	communityStandardId: string
): Map<string, Set<string>> {
	const out = new Map<string, Set<string>>();
	for (const row of db
		.select({ definitionId: clauseCoverage.definitionId, clauseKey: clauseCoverage.clauseKey })
		.from(clauseCoverage)
		.where(eq(clauseCoverage.communityStandardId, communityStandardId))
		.all()) {
		const keys = out.get(row.definitionId) ?? new Set<string>();
		keys.add(row.clauseKey);
		out.set(row.definitionId, keys);
	}
	return out;
}

/** The references of the clauses a definition answers, in the standard's order. */
export function refsAnswered(view: StandardView, keys: Iterable<string> | undefined): string[] {
	return [...(keys ?? [])]
		.map((key) => view.clause(key)?.ref)
		.filter((ref): ref is string => ref !== undefined)
		.sort(compareRefs);
}

/**
 * Definitions grouped by section, in the order every surface lists them: by the
 * first clause each answers, then the older first. One that answers no clause
 * comes after those that do.
 */
export function groupBySection<T extends Pick<Definition, 'id' | 'sectionKey' | 'createdAt'>>(
	view: StandardView,
	rows: T[],
	coverage: Map<string, Set<string>>
): Map<string, T[]> {
	const first = new Map(rows.map((row) => [row.id, refsAnswered(view, coverage.get(row.id))[0]]));
	const out = new Map<string, T[]>();
	for (const row of rows) {
		if (row.sectionKey === null) continue;
		out.set(row.sectionKey, [...(out.get(row.sectionKey) ?? []), row]);
	}
	for (const group of out.values()) {
		group.sort((a, b) => {
			const x = first.get(a.id);
			const y = first.get(b.id);
			return (
				(x && y ? compareRefs(x, y) : x ? -1 : y ? 1 : 0) ||
				a.createdAt.getTime() - b.createdAt.getTime() ||
				a.id.localeCompare(b.id)
			);
		});
	}
	return out;
}

export type ClauseAnswers = {
	/** Countable clauses the section owns. */
	countable: Clause[];
	/** …of those, the ones no adopted definition answers. */
	open: Clause[];
	/** Some definition of the section has an adopted version. */
	adopted: boolean;
	/**
	 * Every countable clause is answered — or, for a section that owns none, a
	 * definition is adopted. The one meaning of "answered" the Path, the counts,
	 * compliance and the claim all read.
	 */
	answered: boolean;
};

/** What each authored section has and still lacks. */
export function sectionAnswers(
	db: Db,
	standard: { row: { id: string }; view: StandardView }
): Map<string, ClauseAnswers> {
	const { row, view } = standard;
	const adoptedSections = new Set(
		db
			.select({ sectionKey: definition.sectionKey })
			.from(definition)
			.where(
				and(
					eq(definition.communityStandardId, row.id),
					eq(definition.scope, 'standard'),
					isNotNull(definition.adoptedVersionId)
				)
			)
			.all()
			.map((found) => found.sectionKey!)
	);
	const covered = new Set(
		db
			.select({ clauseKey: clauseCoverage.clauseKey })
			.from(clauseCoverage)
			.innerJoin(definition, eq(definition.id, clauseCoverage.definitionId))
			.where(
				and(
					eq(clauseCoverage.communityStandardId, row.id),
					eq(definition.scope, 'standard'),
					isNotNull(definition.adoptedVersionId)
				)
			)
			.all()
			.map((found) => found.clauseKey)
	);

	const owned = new Map<string, Clause[]>();
	for (const clause of view.countableClauses()) {
		if (!clause.owner) continue;
		owned.set(clause.owner, [...(owned.get(clause.owner) ?? []), clause]);
	}

	return new Map(
		view.authoredSections().map((section) => {
			const countable = (owned.get(section.key) ?? []).sort((a, b) => compareRefs(a.ref, b.ref));
			const open = countable.filter((clause) => !covered.has(clause.key));
			const adopted = adoptedSections.has(section.key);
			return [
				section.key,
				{ countable, open, adopted, answered: countable.length > 0 ? open.length === 0 : adopted }
			];
		})
	);
}

/**
 * The threads working on what a section still has to decide, by section, in the
 * order they are given.
 *
 * Every thread of a section nothing has answered. Once part of it is answered, a
 * thread about that part — linked to its definition, or on a clause it covers —
 * is not where the open clauses get decided, and offering it as that would hide
 * the fact that nobody has started (design D9).
 */
export function openWork<
	T extends { definitionId: string | null; sectionKey: string | null; clauseKey: string | null }
>(
	threads: T[],
	sectionOfThread: (thread: T) => string | null,
	answers: ReadonlyMap<string, ClauseAnswers>
): Map<string, T[]> {
	const out = new Map<string, T[]>();
	for (const thread of threads) {
		const sectionKey = sectionOfThread(thread);
		if (!sectionKey) continue;
		const section = answers.get(sectionKey);
		if (section?.adopted) {
			const { countable, open } = section;
			const settled = countable.some(
				(clause) => isClause(thread.clauseKey, clause) && !open.includes(clause)
			);
			if (thread.definitionId || settled) continue;
		}
		out.set(sectionKey, [...(out.get(sectionKey) ?? []), thread]);
	}
	return out;
}

/** A thread opened before keys were stored can name its clause by reference. */
const isClause = (named: string | null, clause: Clause) =>
	named === clause.key || named === clause.ref;

/**
 * Is this discussion about this definition? (design D5)
 *
 * A linked thread is about the definition it is linked to and no other. An
 * unlinked one is about its section — so about all of its definitions, unless it
 * names a required clause an adopted definition does not answer: a discussion
 * about §2.2.4 does not put the rule for §2.2.3 up for discussion.
 */
export function concernsDefinition(
	view: StandardView,
	thread: { definitionId: string | null; clauseKey: string | null },
	/** `sectionOf` the thread, which the caller has already worked out. */
	threadSection: string | null,
	row: Pick<Definition, 'id' | 'sectionKey' | 'adoptedVersionId'>,
	covered: ReadonlySet<string> | undefined
): boolean {
	if (thread.definitionId) return thread.definitionId === row.id;
	if (row.sectionKey === null || threadSection !== row.sectionKey) return false;
	if (row.adoptedVersionId === null || !thread.clauseKey) return true;
	const clause = view.clause(thread.clauseKey) ?? view.clauseByRef(thread.clauseKey);
	const asksForAnAnswer =
		clause?.owner === row.sectionKey &&
		clause.normativity === 'MUST' &&
		clause.disposition === 'defined_by_section';
	return !asksForAnAnswer || (covered?.has(clause.key) ?? false);
}
