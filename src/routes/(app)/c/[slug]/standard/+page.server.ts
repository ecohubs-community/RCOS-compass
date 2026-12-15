import { getDb } from '#lib/server/db/index.ts';
import { activeStandardView, answeredSections } from '#lib/server/services/completeness.ts';
import { definitionsBySection } from '#lib/server/services/definitions.ts';
import { layerChecks } from '#lib/server/services/layer-checks.ts';
import { standardStatuses } from '#lib/server/services/provenance.ts';
import {
	coverageByDefinition,
	definitionName,
	refsAnswered
} from '#lib/server/services/section-definitions.ts';
import type { PageServerLoad } from './$types';

/**
 * The standard browser. UI spec §4.2 — the spec, readable, with the community's
 * own status woven in. "This is the page you show a sceptical member."
 *
 * Grouped by artifact rather than listing 213 clauses: a member reading this is
 * asking "what does it want from us and where are we", not "what is clause
 * 3.6.4".
 */
export const load: PageServerLoad = ({ locals, url }) => {
	const ctx = locals.ctx!;
	const db = getDb();
	const standard = activeStandardView(db, ctx);
	if (!standard) return { artifacts: [], layers: [], counts: null, filters: { gapsOnly: false } };

	const answered = answeredSections(db, standard.row.id);
	const bySection = definitionsBySection(ctx, { db });
	const coverage = coverageByDefinition(db, standard.row.id);
	const gapsOnly = url.searchParams.get('gaps') === '1';
	const statuses = standardStatuses(ctx, { db });

	// Built once. `countableClauses()` re-filters all 213 clauses on every call,
	// and this page has 94 sections to render.
	/**
	 * The glossary term a section defines, where the standard says so.
	 *
	 * An exact mapping from `glossary.yaml`'s `definedBy` rather than matching a
	 * title against a term — a guess would be wrong quietly, and quietly wrong
	 * about which rule defines "Member" is worse than showing nothing.
	 */
	const termBySection = new Map(
		standard.view.glossary
			.filter((term) => term.definedBy)
			.map((term) => [
				term.definedBy!,
				{
					key: term.key,
					label: standard.view.localise(term.i18n, ctx.community.locale as 'en').value.term
				}
			])
	);

	// Every clause a section owns, MAY and INFORMATIVE included: each ref is the
	// anchor a clause link lands on (`links.clause`), and a Path item citing
	// §2.1.5 has to find it here.
	const refsBySection = new Map<string, string[]>();
	for (const clause of standard.view.clauses) {
		if (!clause.owner) continue;
		refsBySection.set(clause.owner, [...(refsBySection.get(clause.owner) ?? []), clause.ref]);
	}

	const artifacts = standard.view.artifacts
		.map((artifact) => {
			const authored = standard.view.authoredSectionsOf(artifact.key);
			const sections = authored
				.map((section) => {
					const state = statuses.sections.get(section.key);

					return {
						key: section.key,
						title: standard.view.localise(section.i18n, ctx.community.locale as 'en').value.title,
						refs: refsBySection.get(section.key) ?? [],
						definitions: (bySection.get(section.key) ?? []).map((row) => ({
							id: row.id,
							title: definitionName(standard.view, row, ctx.community.locale),
							refs: refsAnswered(standard.view, coverage.get(row.id)),
							status: statuses.definitions.get(row.id)?.status ?? ('drafting' as const),
							rediscussed: statuses.definitions.get(row.id)?.rediscussed ?? false,
							provisional: row.provisional
						})),
						term: termBySection.get(section.key) ?? null,
						// The one derived status, as the definition page and the index show it.
						status: state?.status ?? ('not_started' as const),
						rediscussed: state?.rediscussed ?? false,
						/** Set when adopted text leaves required clauses open; no chip is true then. */
						partly: state?.partly ?? null,
						answered: answered.has(section.key),
						optional: section.optional
					};
				})
				// An unanswered optional section is not a gap: nothing requires it.
				.filter(
					(section) =>
						!gapsOnly ||
						(!section.optional && !section.answered)
				);
			const required = authored.filter((section) => !section.optional);

			return {
				key: artifact.key,
				title: standard.view.localise(artifact.i18n, ctx.community.locale as 'en').value.title,
				layer: artifact.layer,
				mandatory: artifact.mandatory,
				sections,
				// The platform fills these; they are shown as done, never as work.
				filledByPlatform: standard.view.sectionsFilledFromDecision(artifact.key).length,
				answered: required.filter((section) => answered.has(section.key)).length,
				authored: required.length
			};
		})
		.filter((artifact) => artifact.sections.length > 0);

	return {
		artifacts,
		/**
		 * The artifact rules no community writes an answer to (x.y.1–x.y.3), shown
		 * per layer. Not filtered by "only unanswered": a layer whose sections are
		 * all adopted is exactly where these still have something to say.
		 */
		layers: layerChecks(ctx, { db }),
		counts: {
			clauses: standard.view.counts().clauses,
			mandatoryArtifacts: standard.view.counts().mandatoryArtifacts,
			satisfied: answered.size
		},
		filters: { gapsOnly }
	};
};
