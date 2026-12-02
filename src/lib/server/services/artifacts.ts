import { and, eq } from 'drizzle-orm';
import { error } from '@sveltejs/kit';
import { ctxCan, requirePermission, type Ctx } from '../auth/guard.js';
import { getDb, type Db } from '../db/index.js';
import { definition } from '../db/schema/definitions.js';
import type { DefinitionStatus } from '../../shared/definition-status.js';
import { anonymousIn, asSignedIn } from '../auth/audience.js';
import { activeStandardView, answeredSections, progressOf } from './completeness.js';
import { publishedArtifacts } from './public-index.js';
import { renderArtifact, type RenderedSection } from './render-artifact.js';
import { restrictedInClosedLayers } from './layer-checks.js';
import { statusesBySection } from './provenance.js';
import { publicationHistory, type PublicationEvent } from './publishing.js';
import { compareRefs, questionFor } from './requirement.js';

/**
 * One page per artifact (UI spec §4.8, design artboard 15): the sections it
 * requires and what answers each, the community's own additions kept apart,
 * completeness as counts and a share of sections, what stands between it and
 * complete, and its publication.
 *
 * Counts come from `progressOf`, the function readiness and the Artifacts list
 * use, so the page cannot say "5 of 8" while the list says "4 of 8". Local
 * additions never enter them (docs/03 §3a). A restricted definition the reader
 * may not see shows as answered and restricted, with no title or link — what
 * the layer checks already reveal, and no more (`provenance-ui` D14).
 */

export type ArtifactSection = {
	key: string;
	title: string;
	question: string;
	refs: string[];
	/**
	 * Required and written by the community, and so counted. Records, summaries
	 * and optional sections are listed, not counted.
	 */
	counted: boolean;
	/** Written by the community if it wants to; never counted, never a blocker. */
	optional: boolean;
	definitionId: string | null;
	status: DefinitionStatus;
	provisional: boolean;
	restricted: boolean;
};

export type Blocker =
	| { kind: 'missing'; sectionKey: string; title: string; question: string }
	| { kind: 'provisional'; sectionKey: string; title: string; definitionId: string | null }
	| { kind: 'restricted'; sectionKey: string; title: string; definitionId: string | null }
	| { kind: 'open_proposal'; sectionKey: string; title: string; definitionId: string };

export type ArtifactDetail = {
	key: string;
	title: string;
	summary: string | null;
	layer: number | null;
	layerName: string | null;
	mandatory: boolean;
	sections: ArtifactSection[];
	local: { definitionId: string; title: string; adopted: boolean }[];
	answered: number;
	authored: number;
	/** Of sections answered — inward only, never compliance (`provenance-ui` D4). */
	percent: number;
	complete: boolean;
	blockers: Blocker[];
	/** Every adopted answer is world-readable, some are, or none. */
	publication: 'public' | 'partly' | 'internal' | 'nothing_adopted';
	history: PublicationEvent[];
	/** The adopted text of each answered section the reader may read. */
	text: RenderedSection[];
};

export function artifactDetail(ctx: Ctx, key: string, options: { db?: Db } = {}): ArtifactDetail {
	requirePermission(ctx, 'community.read');
	const db = options.db ?? getDb();
	const standard = activeStandardView(db, ctx);
	const artifact = standard?.view.artifact(key);
	// An artifact the adopted standard does not have answers like one from
	// another community: not found.
	if (!standard || !artifact) error(404, 'Not found');
	const { view } = standard;
	const locale = ctx.community.locale;
	const seeRestricted = ctxCan(ctx, 'exception.read');

	const answered = answeredSections(db, standard.row.id);
	const progress = progressOf(standard, key, answered);
	const statuses = statusesBySection(ctx, { db });
	const rows = new Map(
		db
			.select()
			.from(definition)
			.where(
				and(
					eq(definition.communityId, ctx.community.id),
					eq(definition.communityStandardId, standard.row.id)
				)
			)
			.all()
			.map((row) => [row.sectionKey, row])
	);
	const authoredKeys = new Set(view.authoredSectionsOf(key).map((section) => section.key));
	const requiredKeys = new Set(view.requiredSectionsOf(key).map((section) => section.key));

	const sections: ArtifactSection[] = view.sectionsOf(key).map((section) => {
		const row = rows.get(section.key);
		const restricted = row?.visibility === 'restricted';
		const hidden = restricted && !seeRestricted;
		return {
			key: section.key,
			title: view.localise(section.i18n, locale).value.title,
			question: questionFor(view, section.key, locale),
			refs: view.clauses
				.filter((clause) => clause.owner === section.key)
				.map((clause) => clause.ref)
				.sort(compareRefs),
			counted: requiredKeys.has(section.key),
			optional: authoredKeys.has(section.key) && !requiredKeys.has(section.key),
			definitionId: hidden ? null : (row?.id ?? null),
			status: statuses.get(section.key)?.status ?? 'not_started',
			provisional: row?.provisional ?? false,
			restricted
		};
	});

	const local = db
		.select()
		.from(definition)
		.where(
			and(
				eq(definition.communityId, ctx.community.id),
				eq(definition.scope, 'local'),
				eq(definition.attachRcosArtifactKey, key)
			)
		)
		.all()
		.filter((row) => row.visibility !== 'restricted' || seeRestricted)
		.map((row) => ({
			definitionId: row.id,
			title: row.title ?? 'Untitled',
			adopted: row.adoptedVersionId !== null
		}));

	// The three things compliance reads, then work already under way.
	const restrictedHere = new Set(
		restrictedInClosedLayers(db, ctx.community.id, standard.row.id, view)
			.filter((entry) => authoredKeys.has(entry.sectionKey))
			.map((entry) => entry.sectionKey)
	);
	const counted = sections.filter((section) => section.counted);
	const blockers: Blocker[] = [
		...counted
			.filter((section) => !answered.has(section.key))
			.map((section) => ({
				kind: 'missing' as const,
				sectionKey: section.key,
				title: section.title,
				question: section.question
			})),
		...counted
			.filter((section) => answered.has(section.key) && section.provisional)
			.map((section) => ({
				kind: 'provisional' as const,
				sectionKey: section.key,
				title: section.title,
				definitionId: section.definitionId
			})),
		...counted
			.filter((section) => restrictedHere.has(section.key))
			.map((section) => ({
				kind: 'restricted' as const,
				sectionKey: section.key,
				title: section.title,
				definitionId: section.definitionId
			})),
		...counted
			.filter(
				(section) =>
					section.definitionId !== null &&
					answered.has(section.key) &&
					statuses.get(section.key)?.rediscussed
			)
			.map((section) => ({
				kind: 'open_proposal' as const,
				sectionKey: section.key,
				title: section.title,
				definitionId: section.definitionId!
			}))
	];

	const adoptedHere = [...rows.values()].filter(
		(row) =>
			row.scope === 'standard' && row.adoptedVersionId !== null && authoredKeys.has(row.sectionKey!)
	);
	const world = adoptedHere.filter((row) => row.visibility === 'world').length;

	return {
		key,
		title: view.localise(artifact.i18n, locale).value.title ?? key,
		summary: view.localise(artifact.i18n, locale).value.summary ?? null,
		layer: artifact.layer,
		layerName:
			artifact.layer === null
				? null
				: (view.meta.layers.find((entry) => entry.n === artifact.layer)?.name ?? null),
		mandatory: artifact.mandatory,
		sections,
		local,
		answered: progress.answered,
		authored: progress.authored,
		percent:
			progress.authored === 0 ? 0 : Math.round((progress.answered / progress.authored) * 100),
		complete: progress.complete,
		blockers,
		publication:
			adoptedHere.length === 0
				? 'nothing_adopted'
				: world === adoptedHere.length
					? 'public'
					: world > 0
						? 'partly'
						: 'internal',
		history: publicationHistory(ctx, key, { db }),
		text: adoptedText(db, ctx, key)
	};
}

/**
 * What the community decided, section by section, as this reader may read it.
 *
 * The page listed which definition answers each section and never the words —
 * a member could see that the Purpose Charter was adopted and not what it
 * says. Through `renderArtifact`, the renderer the public page and the export
 * use, with the reader's own audience: a restricted definition comes back
 * without its text for somebody who may not read it, and nothing here decides
 * that again.
 */
function adoptedText(db: Db, ctx: Ctx, key: string): RenderedSection[] {
	const rendered = renderArtifact(db, asSignedIn(ctx), key);
	return rendered ? rendered.sections.filter((section) => section.body !== null) : [];
}

export type ArtifactRow = {
	key: string;
	title: string;
	summary: string | null;
	layer: number | null;
	mandatory: boolean;
	authored: number;
	answered: number;
	/** Of sections answered — progress, never compliance (`provenance-ui` D4). */
	percent: number;
	complete: boolean;
	published: boolean;
	/**
	 * The first section still without an adopted definition — where "Start it"
	 * should land, so the button opens the work rather than the top of a page
	 * somebody then has to read through.
	 */
	firstMissing: string | null;
};

export type ArtifactCounts = {
	/** Mandatory artifacts — the number the sidebar shows, and the claim reads. */
	required: number;
	/** …of those, complete. */
	complete: number;
	/** Artifacts the standard offers and does not require; never in `required`. */
	optional: number;
	/** Required and not begun: the ones that make the outward claim false. */
	notStarted: number;
	published: number;
	mandatoryIncomplete: number;
};

/**
 * The Artifacts list: every artifact, in the standard's order, and the counts
 * above it.
 *
 * The order is the standard's own, by layer then position, rather than by how
 * far along each one is. Sorting by progress would put the finished work at the
 * top and bury what is missing, which is the opposite of what the list is for.
 *
 * The headline count is of *mandatory* artifacts. It said "3 of 22" while the
 * sidebar said "3 of 21" — the same fact counted over two sets — and a page
 * whose value is that its numbers are checkable cannot have two of them
 * disagree (`openspec/changes/members-come-back`).
 */
export function listArtifacts(
	ctx: Ctx,
	options: { db?: Db } = {}
): { artifacts: ArtifactRow[]; counts: ArtifactCounts } | null {
	requirePermission(ctx, 'community.read');
	const db = options.db ?? getDb();
	const standard = activeStandardView(db, ctx);
	if (!standard) return null;

	const answered = answeredSections(db, standard.row.id);
	/**
	 * What a stranger can see, asked as a stranger.
	 *
	 * `anonymousIn` rather than this member's own audience: "on your public page"
	 * has to mean what the public can read, and a steward's view of it would
	 * count things nobody outside can open.
	 */
	const published = new Set(
		publishedArtifacts(db, anonymousIn(ctx.community.id)).map((a) => a.key)
	);
	const locale = ctx.community.locale as 'en';

	const artifacts: ArtifactRow[] = standard.view.artifacts
		.map((artifact) => {
			const progress = progressOf(standard, artifact.key, answered);
			const text = standard.view.localise(artifact.i18n, locale).value;
			return {
				key: artifact.key,
				title: text.title ?? artifact.key,
				summary: text.summary,
				layer: artifact.layer,
				mandatory: artifact.mandatory,
				authored: progress.authored,
				answered: progress.answered,
				percent:
					progress.authored === 0 ? 0 : Math.round((progress.answered / progress.authored) * 100),
				complete: progress.complete,
				published: published.has(artifact.key),
				firstMissing: progress.missing[0] ?? null
			};
		})
		.sort((a, b) => (a.layer ?? 99) - (b.layer ?? 99) || a.title.localeCompare(b.title));

	const required = artifacts.filter((a) => a.mandatory);
	return {
		artifacts,
		counts: {
			required: required.length,
			complete: required.filter((a) => a.complete).length,
			optional: artifacts.length - required.length,
			notStarted: required.filter((a) => a.answered === 0).length,
			published: artifacts.filter((a) => a.published).length,
			mandatoryIncomplete: required.filter((a) => !a.complete).length
		}
	};
}
