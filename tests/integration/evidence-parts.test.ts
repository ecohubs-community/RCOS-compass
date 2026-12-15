import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Ctx } from '../../src/lib/server/auth/guard.js';
import { setDbForTests, type Db } from '../../src/lib/server/db/index.js';
import { definitionDraft } from '../../src/lib/server/db/schema/definitions.js';
import { evidence, evidencePart, passage } from '../../src/lib/server/db/schema/documents.js';
import {
	changeClause,
	definitionOrigin,
	mapPassages,
	reconfirmCandidates,
	reconfirmStale,
	staleEvidenceForDocument,
	turnIntoDefinition
} from '../../src/lib/server/services/evidence.js';
import { evidenceForDefinition } from '../../src/lib/server/services/provenance.js';
import { workspaceView } from '../../src/lib/server/services/workspace.js';
import { getStandard } from '../../src/lib/server/standard/index.js';
import { createTestDb } from '../support/db.js';
import { adoptStandard, makeDocument, makeEvidence, makePassage } from '../support/documents.js';
import { catchRefusal } from '../support/errors.js';
import { makeCommunity, makeMembership, makeUser } from '../support/factories.js';

/**
 * One claim over several passages of a document — a paragraph that breaks
 * across a page, a rule stated in two places. The `multi-passage-evidence`
 * change's `evidence` and `mapping-workspace` deltas.
 */
const NOW = Date.UTC(2026, 11, 3, 12, 0, 0);
const view = getStandard('rcos-core', '0.1');
const CHOSEN = view.clauseByRef('3.6.2')!;
const OTHER = view.clauseByRef('3.3.2')!;

/** The real case: one paragraph on leaving, broken by the page. */
const FOOT_OF_PAGE_2 = 'A member who wishes to leave gives the stewards sixty days notice, and the';
const TOP_OF_PAGE_3 = 'community settles their share of the commons within the following season.';

let db: Db;
let cleanup: () => void;
let ana: Ctx;
let standardId: string;

beforeEach(() => {
	({ db, cleanup } = createTestDb());
	setDbForTests(db);
	const home = makeCommunity(db, { slug: 'valle-verde' });
	standardId = adoptStandard(db, home.id);
	const person = makeUser(db, { email: 'ana@example.org' });
	ana = {
		user: person,
		community: home,
		membership: makeMembership(db, home.id, person.id, { role: 'member' }),
		now: () => NOW
	};
});

afterEach(() => {
	setDbForTests(null);
	cleanup();
});

/** A document whose leaving paragraph breaks from page 2 onto page 3. */
function splitParagraph() {
	const doc = makeDocument(db, ana.community.id, { filename: 'bylaws-2019.pdf' });
	const before = makePassage(db, doc.id, { page: 2, ordinal: 1, text: 'Members meet monthly.' });
	const foot = makePassage(db, doc.id, { page: 2, ordinal: 2, text: FOOT_OF_PAGE_2 });
	const top = makePassage(db, doc.id, { page: 3, ordinal: 1, text: TOP_OF_PAGE_3 });
	return { doc, before, foot, top };
}

const partsFor = (evidenceId: string) =>
	db.select().from(evidencePart).where(eq(evidencePart.evidenceId, evidenceId)).all();

function outsider(): Ctx {
	const elsewhere = makeCommunity(db, { slug: 'elsewhere' });
	adoptStandard(db, elsewhere.id);
	const marco = makeUser(db, { email: 'marco@example.org' });
	return {
		user: marco,
		community: elsewhere,
		membership: makeMembership(db, elsewhere.id, marco.id, { role: 'steward', isOwner: true }),
		now: () => NOW
	};
}

describe('mapping several passages as one claim', () => {
	it('records one confirmed claim over a paragraph split across two pages', () => {
		const { doc, foot, top } = splitParagraph();

		const claim = mapPassages(
			ana,
			{
				clause: CHOSEN.ref,
				parts: [{ passageId: foot.id }, { passageId: top.id, excerpt: { start: 0, end: 52 } }]
			},
			{ db }
		);

		expect(claim).toMatchObject({
			passageId: foot.id,
			documentId: doc.id,
			clauseKey: CHOSEN.key,
			state: 'confirmed',
			suggestedBy: 'human',
			confirmedBy: ana.user.id,
			excerptStart: null,
			quote: FOOT_OF_PAGE_2
		});
		expect(partsFor(claim.id)).toEqual([
			{
				evidenceId: claim.id,
				ordinal: 2,
				passageId: top.id,
				quote: TOP_OF_PAGE_3,
				excerptStart: 0,
				excerptEnd: 52
			}
		]);
		expect(db.select().from(evidence).all()).toHaveLength(1);
	});

	it('stores the parts in the document-s order, whatever order they were chosen in', () => {
		const { foot, top } = splitParagraph();

		const claim = mapPassages(
			ana,
			{ clause: CHOSEN.ref, parts: [{ passageId: top.id }, { passageId: foot.id }] },
			{ db }
		);

		expect(claim.passageId).toBe(foot.id);
		expect(partsFor(claim.id).map((part) => part.passageId)).toEqual([top.id]);
	});

	it('re-mapping the same first passage to the same clause replaces the later parts', () => {
		const { before, foot, top } = splitParagraph();
		const first = mapPassages(
			ana,
			{ clause: CHOSEN.ref, parts: [{ passageId: before.id }, { passageId: foot.id }] },
			{ db }
		);

		const again = mapPassages(
			ana,
			{ clause: CHOSEN.ref, parts: [{ passageId: before.id }, { passageId: top.id }] },
			{ db }
		);

		expect(again.id).toBe(first.id);
		expect(partsFor(first.id).map((part) => part.passageId)).toEqual([top.id]);
		expect(db.select().from(evidence).all()).toHaveLength(1);
	});

	it('confirms an open suggestion for the first passage rather than filing a second claim', () => {
		const { foot, top } = splitParagraph();
		const guess = makeEvidence(db, {
			communityId: ana.community.id,
			communityStandardId: standardId,
			passage: foot,
			clauseKey: CHOSEN.key,
			state: 'suggested'
		});

		const claim = mapPassages(
			ana,
			{ clause: CHOSEN.ref, parts: [{ passageId: foot.id }, { passageId: top.id }] },
			{ db }
		);

		expect(claim.id).toBe(guess.id);
		expect(claim.state).toBe('confirmed');
		expect(partsFor(claim.id)).toHaveLength(1);
	});

	it('refuses a person who may not map, and records nothing', () => {
		const { foot, top } = splitParagraph();
		const reader = { ...ana, membership: { ...ana.membership, role: 'observer' as never } };

		expect(
			catchRefusal(() =>
				mapPassages(
					reader,
					{ clause: CHOSEN.ref, parts: [{ passageId: foot.id }, { passageId: top.id }] },
					{ db }
				)
			)?.status
		).toBe(403);
		expect(db.select().from(evidence).all()).toHaveLength(0);
	});

	it('answers a passage of another community among the parts as one that does not exist', () => {
		const { foot } = splitParagraph();
		const theirs = outsider();
		const theirDoc = makeDocument(db, theirs.community.id);
		const theirPassage = makePassage(db, theirDoc.id, { text: 'Their own rule.' });

		expect(
			catchRefusal(() =>
				mapPassages(
					ana,
					{ clause: CHOSEN.ref, parts: [{ passageId: foot.id }, { passageId: theirPassage.id }] },
					{ db }
				)
			)?.status
		).toBe(404);
		expect(
			catchRefusal(() =>
				mapPassages(
					ana,
					{ clause: CHOSEN.ref, parts: [{ passageId: foot.id }, { passageId: 'no-such-id' }] },
					{ db }
				)
			)?.status
		).toBe(404);
		expect(db.select().from(evidence).all()).toHaveLength(0);
	});

	it('refuses passages from two documents', () => {
		const { foot } = splitParagraph();
		const policy = makeDocument(db, ana.community.id, { filename: 'membership-policy.pdf' });
		const elsewhere = makePassage(db, policy.id, { text: 'Leaving is by consent.' });

		const refusal = catchRefusal(() =>
			mapPassages(
				ana,
				{ clause: CHOSEN.ref, parts: [{ passageId: foot.id }, { passageId: elsewhere.id }] },
				{ db }
			)
		);
		expect(refusal?.status).toBe(400);
		expect(db.select().from(evidence).all()).toHaveLength(0);
	});

	it('refuses the same passage twice, a heading, too many parts, none, and an excerpt outside its own passage', () => {
		const { doc, foot, top } = splitParagraph();
		const heading = makePassage(db, doc.id, {
			page: 3,
			ordinal: 0,
			kind: 'heading',
			text: 'Leaving'
		});
		const many = Array.from({ length: 13 }, (_, index) =>
			makePassage(db, doc.id, { page: 9, ordinal: index, text: `Rule ${index}.` })
		);
		const refused = (parts: Parameters<typeof mapPassages>[1]['parts']) =>
			catchRefusal(() => mapPassages(ana, { clause: CHOSEN.ref, parts }, { db }))?.status;

		expect(refused([{ passageId: foot.id }, { passageId: foot.id }])).toBe(400);
		expect(refused([{ passageId: foot.id }, { passageId: heading.id }])).toBe(400);
		expect(refused(many.map((row) => ({ passageId: row.id })))).toBe(400);
		expect(refused([])).toBe(400);
		// A range that fits the first part's text but not the second's.
		expect(
			refused([
				{ passageId: foot.id, excerpt: { start: 0, end: 70 } },
				{ passageId: top.id, excerpt: { start: 0, end: TOP_OF_PAGE_3.length + 5 } }
			])
		).toBe(400);
		expect(db.select().from(evidence).all()).toHaveLength(0);
		expect(db.select().from(evidencePart).all()).toHaveLength(0);
	});

	it('a blank clause asks for one, rather than naming a clause that is not there', () => {
		const { foot } = splitParagraph();
		for (const clause of ['', '   ']) {
			const refusal = catchRefusal(() =>
				mapPassages(ana, { clause, parts: [{ passageId: foot.id }] }, { db })
			);
			expect(refusal?.status).toBe(400);
			expect(refusal?.message).toBe('Choose a clause first.');
		}
	});

	it('changing the clause carries every part across', () => {
		const { foot, top } = splitParagraph();
		const claim = mapPassages(
			ana,
			{ clause: OTHER.ref, parts: [{ passageId: foot.id }, { passageId: top.id }] },
			{ db }
		);

		const corrected = changeClause(ana, claim.id, CHOSEN.ref, { db });

		expect(corrected.clauseKey).toBe(CHOSEN.key);
		expect(partsFor(corrected.id).map((part) => part.passageId)).toEqual([top.id]);
	});
});

describe('the words of a claim over several passages', () => {
	it('drafts a definition from both halves as one paragraph', () => {
		const { foot, top } = splitParagraph();
		const claim = mapPassages(
			ana,
			{ clause: CHOSEN.ref, parts: [{ passageId: foot.id }, { passageId: top.id }] },
			{ db }
		);

		const made = turnIntoDefinition(ana, claim.id, { db });
		expect(made.kind).toBe('draft');
		const draft = db
			.select()
			.from(definitionDraft)
			.where(eq(definitionDraft.definitionId, made.kind === 'draft' ? made.definitionId : ''))
			.get()!;
		expect(draft.body).toBe(`${FOOT_OF_PAGE_2} ${TOP_OF_PAGE_3}`);

		const id = made.kind === 'draft' ? made.definitionId : '';
		expect(definitionOrigin(ana, id, { db })!.quote).toBe(`${FOOT_OF_PAGE_2} ${TOP_OF_PAGE_3}`);
		expect(evidenceForDefinition(ana, id, { db })[0]!.quote).toBe(
			`${FOOT_OF_PAGE_2} ${TOP_OF_PAGE_3}`
		);
	});

	it('shows one card that names both pages, found from either half, with each half highlighted', () => {
		const { doc, foot, top } = splitParagraph();
		const claim = mapPassages(
			ana,
			{
				clause: CHOSEN.ref,
				parts: [
					{ passageId: foot.id, excerpt: { start: 29, end: FOOT_OF_PAGE_2.length } },
					{ passageId: top.id, excerpt: { start: 0, end: 52 } }
				]
			},
			{ db }
		);

		const workspace = workspaceView(ana, doc.id, { page: 3, passage: top.id }, { db });
		expect(workspace.cards).toHaveLength(1);
		const [card] = workspace.cards;
		expect(card).toMatchObject({
			evidenceId: claim.id,
			passageId: foot.id,
			parts: [
				{ passageId: foot.id, page: 2 },
				{ passageId: top.id, page: 3 }
			],
			quote: `${FOOT_OF_PAGE_2.slice(29)} ${TOP_OF_PAGE_3.slice(0, 52).trimEnd()}`
		});
		expect(workspace.selected).toBe(top.id);
		// Page 3's half is highlighted on page 3, as confirmed, on its own words.
		const topOnPaper = workspace.paper.passages.find((row) => row.id === top.id)!;
		expect(topOnPaper.highlight).toBe('confirmed');
		expect(topOnPaper.segments.filter((segment) => segment.marked)).toHaveLength(1);
		expect(workspace.governancePages).toEqual([2, 3]);
	});
});

describe('a claim over several passages when the file changes', () => {
	/** What a replacement does to the rows: stale the claims, drop the passages, write new ones. */
	function replaceWith(doc: { id: string }, texts: string[]) {
		staleEvidenceForDocument(db, doc.id);
		db.delete(passage).where(eq(passage.documentId, doc.id)).run();
		return texts.map((text, index) => makePassage(db, doc.id, { page: 1, ordinal: index, text }));
	}

	it('goes stale as a whole, keeps both halves- words, and is offered back when both are unchanged', () => {
		const { doc, foot, top } = splitParagraph();
		const claim = mapPassages(
			ana,
			{
				clause: CHOSEN.ref,
				parts: [{ passageId: foot.id }, { passageId: top.id, excerpt: { start: 0, end: 52 } }]
			},
			{ db }
		);

		const [, newFoot, newTop] = replaceWith(doc, [
			'A new preamble.',
			FOOT_OF_PAGE_2,
			TOP_OF_PAGE_3
		]);
		const stale = db.select().from(evidence).where(eq(evidence.id, claim.id)).get()!;
		expect(stale).toMatchObject({ state: 'stale', passageId: null, quote: FOOT_OF_PAGE_2 });
		expect(partsFor(claim.id)).toEqual([
			expect.objectContaining({ passageId: null, quote: TOP_OF_PAGE_3 })
		]);

		expect(reconfirmCandidates(ana, doc.id, { db })).toEqual([
			expect.objectContaining({
				evidenceId: claim.id,
				passageId: newFoot!.id,
				partPassageIds: [newTop!.id],
				quote: `${FOOT_OF_PAGE_2} ${TOP_OF_PAGE_3}`
			})
		]);
		// Offered is not re-made: nothing is repointed until a member says so.
		expect(partsFor(claim.id)[0]!.passageId).toBeNull();

		const back = reconfirmStale(ana, claim.id, { db });
		expect(back).toMatchObject({ state: 'confirmed', passageId: newFoot!.id });
		expect(partsFor(claim.id)).toEqual([
			expect.objectContaining({ passageId: newTop!.id, excerptStart: 0, excerptEnd: 52 })
		]);
	});

	it('is not offered when one half changed, and stays readable with both halves- words', () => {
		const { doc, foot, top } = splitParagraph();
		const claim = mapPassages(
			ana,
			{ clause: CHOSEN.ref, parts: [{ passageId: foot.id }, { passageId: top.id }] },
			{ db }
		);

		replaceWith(doc, [FOOT_OF_PAGE_2, 'community settles their share within a year.']);

		expect(reconfirmCandidates(ana, doc.id, { db })).toEqual([]);
		expect(catchRefusal(() => reconfirmStale(ana, claim.id, { db }))?.status).toBe(409);
		expect(partsFor(claim.id)[0]!.quote).toBe(TOP_OF_PAGE_3);
	});

	it('is not offered when the new file has the halves the other way round', () => {
		const { doc, foot, top } = splitParagraph();
		mapPassages(
			ana,
			{ clause: CHOSEN.ref, parts: [{ passageId: foot.id }, { passageId: top.id }] },
			{ db }
		);

		replaceWith(doc, [TOP_OF_PAGE_3, FOOT_OF_PAGE_2]);

		expect(reconfirmCandidates(ana, doc.id, { db })).toEqual([]);
	});

	it('gives a scan-s new suggestion for the first half the claim-s later parts when re-confirmed', () => {
		const { doc, foot, top } = splitParagraph();
		const claim = mapPassages(
			ana,
			{ clause: CHOSEN.ref, parts: [{ passageId: foot.id }, { passageId: top.id }] },
			{ db }
		);
		const [newFoot, newTop] = replaceWith(doc, [FOOT_OF_PAGE_2, TOP_OF_PAGE_3]);
		const again = makeEvidence(db, {
			communityId: ana.community.id,
			communityStandardId: standardId,
			passage: newFoot!,
			clauseKey: CHOSEN.key,
			state: 'suggested'
		});

		const confirmed = reconfirmStale(ana, claim.id, { db });

		expect(confirmed.id).toBe(again.id);
		expect(partsFor(again.id).map((part) => part.passageId)).toEqual([newTop!.id]);
		expect(db.select().from(evidence).where(eq(evidence.id, claim.id)).get()!.state).toBe('stale');
	});
});
