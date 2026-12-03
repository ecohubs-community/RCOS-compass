import { and, eq, inArray } from 'drizzle-orm';
import type { Ctx } from '../auth/guard.js';
import { getDb, type Db } from '../db/index.js';
import { user } from '../db/schema/auth.js';
import { evidence, type Document } from '../db/schema/documents.js';
import { membership } from '../db/schema/tenancy.js';
import { buildPaper, paragraphNumbers, type Paper } from '../documents/paper.js';
import { isStored } from '../documents/storage.js';
import { activeStandardView } from './completeness.js';
import { getDocument, listPassages, mappingInputFor } from './documents.js';
import { languageCoverage, reconfirmCandidates } from './evidence.js';
import { partsOf } from './evidence-parts.js';
import { claimWords } from '../../shared/claim-words.js';
import { kindOf } from './library.js';
import { documentCounts, type DocumentCounts } from './mapping-counts.js';
import { scanAvailability, type ScanAvailability } from './mapping.js';
import {
	canMarkDone,
	mappingStateOf,
	scanIsLive,
	type MappingState,
	type ScanStatus
} from './mapping-state.js';
import { personLabel } from './person.js';
import { standardName } from './requirement.js';
import type { Normativity } from '../standard/types.js';

/**
 * One document's mapping workspace, as the screen needs it. Designs 05 and 16b;
 * the change's `mapping-workspace` and `document-viewer` specs.
 *
 * The two-pane layout and the phone queue read the same object, so nothing
 * either offers can exist for one width only. Confidence is stored and never
 * leaves this module: a card says *why*, in a sentence, and not how sure a model
 * claimed to be.
 */

export type CardState = 'suggested' | 'confirmed' | 'dismissed';

export type WorkspaceCard = {
	evidenceId: string;
	passageId: string;
	page: number;
	/** ¶ within the page, paragraphs only. */
	number: number;
	/**
	 * The excerpt, where the claim has one; otherwise the whole passage. For a
	 * claim over several passages, every part's words, joined.
	 */
	quote: string;
	state: CardState;
	clauseKey: string;
	clauseRef: string;
	clauseTitle: string;
	reason: string | null;
	suggestedBy: 'ai' | 'human';
	excerpt: { start: number; end: number } | null;
	/**
	 * Every passage the claim rests on, in the document's order, the first being
	 * `passageId`. One entry for a claim about one passage (`multi-passage-evidence`).
	 */
	parts: { passageId: string; page: number; number: number }[];
	confirmer: string | null;
	confirmedAt: number | null;
	/** The clause has a section that answers it, so a definition can start here. */
	definable: boolean;
};

export type Requirement = {
	key: string;
	ref: string;
	title: string;
	text: string;
	normativity: Normativity;
	layer: number;
	layerName: string | null;
	artifact: string | null;
	/** "RCOS-Core v0.1" — the standard this community adopted, by name. */
	standard: string;
};

/** A stored excerpt range, or null when the claim is about the whole passage. */
const rangeOf = (row: { excerptStart: number | null; excerptEnd: number | null }) =>
	row.excerptStart !== null && row.excerptEnd !== null
		? { start: row.excerptStart, end: row.excerptEnd }
		: null;

/** A stored line box as `{x, y, w, h, start, end}`: PDF user space, and its slice of the text. */
type StoredLine = { x: number; y: number; w: number; h: number; start: number; end: number };

/**
 * A line box on its way to the original view: `[x, y, w, h, start, end]`,
 * coordinates to 0.1 pt. A tuple because every line of a PDF travels — an
 * object would repeat six key names per line and more than double the bytes.
 * `lineBox()` in the viewer's `geometry.ts` reads it back.
 */
export type LineTuple = [x: number, y: number, w: number, h: number, start: number, end: number];

/** Where one paragraph of a PDF sits on its page. Positions only, never text. */
export type ParagraphLines = { passageId: string; page: number; lines: LineTuple[] };

export type OriginalHighlight = {
	passageId: string;
	page: number;
	number: number;
	state: 'open' | 'confirmed';
	/** The passage's opening words, for the highlight's label. */
	words: string;
	/** Its lines are the passage's entry in `paragraphLines`. */
	excerpts: { start: number; end: number }[] | null;
};

export type ClauseOption = {
	key: string;
	ref: string;
	title: string;
	question: string | null;
	layer: number;
};

export type WorkspaceView = {
	document: {
		id: string;
		filename: string;
		kind: string;
		status: Document['status'];
		statusDetail: string | null;
		pagesTotal: number | null;
		pagesExtracted: number | null;
		paged: boolean;
		scanStatus: ScanStatus;
		scanDetail: string | null;
		/** False when the row has outlived its file: nothing can be shown or downloaded but the text. */
		stored: boolean;
	};
	state: MappingState;
	counts: Omit<DocumentCounts, 'documentId'>;
	coverage: { have: number; of: number };
	scan: {
		live: boolean;
		/** Null: this member cannot run AI at all, and no control is shown. */
		availability: ScanAvailability | null;
	};
	canMarkDone: boolean;
	done: boolean;
	paper: Paper;
	selected: string | null;
	cards: WorkspaceCard[];
	requirements: Record<string, Requirement>;
	clauses: ClauseOption[];
	reconfirm: {
		evidenceId: string;
		passageId: string;
		clauseRef: string;
		quote: string;
		confirmer: string | null;
		confirmedAt: number | null;
	}[];
	/** Identified passages on the page shown. */
	identifiedOnPage: number;
	/**
	 * For a PDF's original view: every identified paragraph, drawn over its lines
	 * in `paragraphLines`. Empty for any other format. `excerpts` narrows the
	 * lines to those an excerpt spans; null means the whole passage.
	 */
	highlights: OriginalHighlight[];
	/**
	 * For a PDF's original view: the lines of every paragraph, identified or not,
	 * so a click or a selection anywhere on a page can be told which paragraph it
	 * is in. Headings are left out — they are never mapped. Empty for any other
	 * format.
	 */
	paragraphLines: ParagraphLines[];
	/** Pages holding an identified paragraph, for the thumbnail markers. */
	governancePages: number[];
	/**
	 * The next passage with an open suggestion after the selected one, wrapping —
	 * to the selected one itself when it is the only one left. Null: nothing open.
	 */
	nextOpen: string | null;
};

const NO_COUNTS: Omit<DocumentCounts, 'documentId'> = {
	paragraphs: 0,
	paragraphsRead: 0,
	identified: 0,
	open: 0,
	becameDefinitions: 0,
	governancePages: 0,
	versions: 0,
	confirmedClaims: 0
};

export function workspaceView(
	ctx: Ctx,
	documentId: string,
	asked: { page: number | null; passage: string | null },
	options: { db?: Db } = {}
): WorkspaceView {
	const db = options.db ?? getDb();
	const now = ctx.now();
	const found = getDocument(ctx, documentId, { db });
	const passages = listPassages(ctx, documentId, { db });
	const counted = documentCounts(ctx, documentId, { db });
	const { documentId: _id, ...counts } = counted ?? { documentId, ...NO_COUNTS };
	const input = mappingInputFor(ctx, found, now, { db });
	const standard = activeStandardView(db, ctx);
	const locale = ctx.community.locale as 'en';

	const passageIds = passages.map((row) => row.id);
	const claims =
		passageIds.length === 0
			? []
			: db
					.select({
						evidence,
						name: user.name,
						erasedAt: user.erasedAt,
						displayName: membership.displayName,
						seq: membership.seq
					})
					.from(evidence)
					.leftJoin(user, eq(user.id, evidence.confirmedBy))
					.leftJoin(
						membership,
						and(
							eq(membership.userId, evidence.confirmedBy),
							eq(membership.communityId, ctx.community.id)
						)
					)
					.where(
						and(eq(evidence.communityId, ctx.community.id), inArray(evidence.passageId, passageIds))
					)
					.all();

	const selected = passageIds.includes(asked.passage ?? '') ? asked.passage : null;
	const paged = found.mime === 'application/pdf';
	const laterParts = partsOf(
		db,
		claims.map(({ evidence: row }) => row.id)
	);
	/**
	 * Every passage a claim is about, with that passage's own excerpt — one row
	 * per part, so page 3's half of a split paragraph is highlighted as its own.
	 */
	const claimedPassages = claims.flatMap(({ evidence: row }) => [
		row,
		...(laterParts.get(row.id) ?? []).map((part) => ({
			passageId: part.passageId,
			state: row.state,
			excerptStart: part.excerptStart,
			excerptEnd: part.excerptEnd
		}))
	]);
	const paper = buildPaper({
		paged,
		pagesTotal: found.pagesTotal,
		passages,
		claims: claimedPassages,
		page: asked.page,
		selected
	});

	const numbers = paragraphNumbers(passages);
	const byId = new Map(passages.map((row) => [row.id, row]));
	const order = new Map(passages.map((row, index) => [row.id, index]));

	const titleOf = (key: string): string => {
		const clause = standard?.view.clause(key);
		if (!clause || !standard) return key;
		if (clause.owner) {
			const section = standard.view.section(clause.owner);
			if (section) return standard.view.localise(section.i18n, locale).value.title;
		}
		return clause.specSection?.title ?? clause.ref;
	};

	const cards: WorkspaceCard[] = claims
		.filter(({ evidence: row }) => row.state !== 'stale' && row.passageId !== null)
		.filter(({ evidence: row }) => byId.get(row.passageId!)?.kind === 'paragraph')
		.map(({ evidence: row, name, erasedAt, displayName, seq }) => {
			const excerpt = rangeOf(row);
			const clause = standard?.view.clause(row.clauseKey);
			// Part 1 is the claim row itself; a later part whose passage is gone
			// cannot be on a live claim, but is skipped rather than trusted.
			const parts = [row, ...(laterParts.get(row.id) ?? [])].flatMap((part) => {
				const at = part.passageId ? byId.get(part.passageId) : undefined;
				return at ? [{ at, excerpt: rangeOf(part) }] : [];
			});
			return {
				evidenceId: row.id,
				passageId: row.passageId!,
				page: byId.get(row.passageId!)!.page,
				number: numbers.get(row.passageId!) ?? 0,
				quote: claimWords(
					parts.map(({ at, excerpt: range }) =>
						range ? at.text.slice(range.start, range.end) : at.text
					)
				),
				state: row.state as CardState,
				clauseKey: row.clauseKey,
				clauseRef: clause?.ref ?? row.clauseKey,
				clauseTitle: titleOf(row.clauseKey),
				reason: row.reason,
				suggestedBy: row.suggestedBy,
				excerpt,
				parts: parts.map(({ at }) => ({
					passageId: at.id,
					page: at.page,
					number: numbers.get(at.id) ?? 0
				})),
				confirmer:
					row.confirmedBy === null || row.state !== 'confirmed'
						? null
						: personLabel({ name, erasedAt: erasedAt ?? null, displayName, seq }),
				confirmedAt: row.state === 'confirmed' ? (row.confirmedAt?.getTime() ?? null) : null,
				definable: Boolean(clause?.owner)
			};
		})
		.sort(
			(a, b) =>
				order.get(a.passageId)! - order.get(b.passageId)! ||
				a.clauseRef.localeCompare(b.clauseRef, undefined, { numeric: true })
		);

	const requirements: Record<string, Requirement> = {};
	if (standard) {
		const name = standardName(standard.view);
		for (const card of cards) {
			const clause = standard.view.clause(card.clauseKey);
			if (!clause || requirements[clause.key]) continue;
			const section = clause.owner ? standard.view.section(clause.owner) : undefined;
			const artifact = section ? standard.view.artifact(section.artifact) : undefined;
			requirements[clause.key] = {
				key: clause.key,
				ref: clause.ref,
				title: card.clauseTitle,
				text: standard.view.clauseText(clause, locale).value,
				normativity: clause.normativity,
				layer: clause.layer,
				layerName:
					standard.view.meta.layers.find((layer) => layer.n === clause.layer)?.name ?? null,
				artifact: artifact ? standard.view.localise(artifact.i18n, locale).value.title : null,
				standard: name
			};
		}
	}

	const clauses: ClauseOption[] = standard
		? standard.view
				.countableClauses()
				.filter((clause) => clause.owner !== null)
				.map((clause) => ({
					key: clause.key,
					ref: clause.ref,
					title: titleOf(clause.key),
					question: standard.view.guidance(clause.owner!, locale)?.question ?? null,
					layer: clause.layer
				}))
		: [];

	const confirmerLabel = (userId: string | null): string | null => {
		if (userId === null) return null;
		const person = db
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
			.where(eq(user.id, userId))
			.get();
		return person ? personLabel({ ...person, erasedAt: person.erasedAt ?? null }) : null;
	};

	const open = [
		...new Set(cards.filter((card) => card.state === 'suggested').map((card) => card.passageId))
	];
	const after = selected ? order.get(selected)! : -1;
	const nextOpen = open.find((id) => order.get(id)! > after) ?? open[0] ?? null;

	const onPage = new Set(paper.passages.map((row) => row.id));

	const highlights: OriginalHighlight[] = [];
	if (paged) {
		// Every part of every live claim, each with its own excerpt.
		type Claimed = { state: CardState; excerpt: { start: number; end: number } | null };
		const live = new Map<string, Claimed[]>();
		for (const card of cards) {
			if (card.state === 'dismissed') continue;
			const later = laterParts.get(card.evidenceId) ?? [];
			const onPassages = [
				{ passageId: card.passageId, excerpt: card.excerpt },
				...later.flatMap((part) =>
					part.passageId ? [{ passageId: part.passageId, excerpt: rangeOf(part) }] : []
				)
			];
			for (const on of onPassages) {
				live.set(on.passageId, [
					...(live.get(on.passageId) ?? []),
					{ state: card.state, excerpt: on.excerpt }
				]);
			}
		}
		for (const [passageId, claimsOn] of live) {
			const row = byId.get(passageId)!;
			if (parseLines(row.bbox).length === 0) continue;
			highlights.push({
				passageId,
				page: row.page,
				number: numbers.get(passageId) ?? 0,
				state: claimsOn.some((card) => card.state === 'confirmed') ? 'confirmed' : 'open',
				words: row.text.split(/\s+/).slice(0, 8).join(' '),
				// Any claim about the whole passage makes the whole passage the highlight.
				excerpts: claimsOn.every((card) => card.excerpt)
					? claimsOn.map((card) => card.excerpt!)
					: null
			});
		}
		highlights.sort((a, b) => order.get(a.passageId)! - order.get(b.passageId)!);
	}
	const paragraphLines: ParagraphLines[] = paged
		? passages.flatMap((row) => {
				if (row.kind !== 'paragraph') return [];
				const lines = parseLines(row.bbox).map(toTuple);
				return lines.length === 0 ? [] : [{ passageId: row.id, page: row.page, lines }];
			})
		: [];

	// The same pages `governancePages` counts: any identified paragraph, answered
	// or not — and every page a claim's later parts are on.
	const governancePages = [
		...new Set(cards.flatMap((card) => card.parts.map((part) => part.page)))
	].sort((a, b) => a - b);

	return {
		document: {
			id: found.id,
			filename: found.filename,
			kind: kindOf(found.mime),
			status: found.status,
			statusDetail: found.statusDetail,
			pagesTotal: found.pagesTotal,
			pagesExtracted: found.pagesExtracted,
			paged,
			scanStatus: found.scanStatus,
			scanDetail: found.scanDetail,
			stored: isStored(found.storageKey)
		},
		state: mappingStateOf(input).state,
		counts,
		coverage: languageCoverage(ctx, { db }),
		scan: {
			live: scanIsLive(input),
			availability: (() => {
				const available = scanAvailability(ctx, found, { db });
				return !available.ok && available.reason === null ? null : available;
			})()
		},
		canMarkDone: canMarkDone(input),
		done: found.mappingDoneAt !== null,
		paper,
		selected,
		cards,
		requirements,
		clauses,
		reconfirm: reconfirmCandidates(ctx, documentId, { db }).map((candidate) => ({
			evidenceId: candidate.evidenceId,
			passageId: candidate.passageId,
			clauseRef: candidate.clauseRef,
			quote: candidate.quote,
			confirmer: confirmerLabel(candidate.confirmedBy),
			confirmedAt: candidate.confirmedAt
		})),
		identifiedOnPage: new Set(
			cards.filter((card) => onPage.has(card.passageId)).map((card) => card.passageId)
		).size,
		nextOpen,
		highlights,
		paragraphLines,
		governancePages
	};
}

/** Stored line boxes, defensively: a malformed column is no highlight, never a thrown load. */
function parseLines(bbox: string | null): StoredLine[] {
	if (!bbox) return [];
	try {
		const parsed: unknown = JSON.parse(bbox);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter(
			(line): line is StoredLine =>
				typeof line === 'object' &&
				line !== null &&
				['x', 'y', 'w', 'h', 'start', 'end'].every(
					(key) => typeof (line as Record<string, unknown>)[key] === 'number'
				)
		);
	} catch {
		return [];
	}
}

const tenth = (value: number) => Math.round(value * 10) / 10;

function toTuple(line: StoredLine): LineTuple {
	return [tenth(line.x), tenth(line.y), tenth(line.w), tenth(line.h), line.start, line.end];
}
