import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { anonymousIn, asSignedIn } from '../../src/lib/server/auth/audience.js';
import type { Ctx } from '../../src/lib/server/auth/guard.js';
import { setDbForTests, type Db } from '../../src/lib/server/db/index.js';
import { definition } from '../../src/lib/server/db/schema/definitions.js';
import { artifactDetail, listArtifacts } from '../../src/lib/server/services/artifacts.js';
import type { FreezeInput } from '../../src/lib/server/services/decisions.js';
import { adoptedElsewhere, createDefinition } from '../../src/lib/server/services/definitions.js';
import { listDefinitions } from '../../src/lib/server/services/definitions-index.js';
import { openDiscussion } from '../../src/lib/server/services/discussions.js';
import { printableHtml } from '../../src/lib/server/services/export-pdf.js';
import { glossaryTerm } from '../../src/lib/server/services/glossary.js';
import { layerChecks } from '../../src/lib/server/services/layer-checks.js';
import { lookup } from '../../src/lib/server/services/lookup.js';
import { mirrorFiles } from '../../src/lib/server/services/mirror.js';
import { path } from '../../src/lib/server/services/path.js';
import {
	discussionsForDefinition,
	relatedDefinitions,
	sectionNeighbours,
	standardStatuses
} from '../../src/lib/server/services/provenance.js';
import { listSelfAudits, runSelfAudit } from '../../src/lib/server/services/self-audit.js';
import { publish } from '../../src/lib/server/services/publishing.js';
import {
	artifactToMarkdown,
	renderArtifact
} from '../../src/lib/server/services/render-artifact.js';
import { createTestDb } from '../support/db.js';
import {
	adopt as adoptIn,
	key,
	OUT_OF_SCOPE,
	propose as proposeIn,
	seatCommunity,
	seatMember,
	view
} from '../support/section.js';

/**
 * Two definitions in one section, on every surface that used to read "the"
 * definition of a section (`openspec/changes/definitions-answer-clauses`).
 *
 * One community, one shape: "Explicitly Out of Scope" answered for §2.2.3 by its
 * first definition and for §2.2.4 by "Commercial use", with §2.2.5 open. Each
 * surface is asked by whoever might see too much of it.
 */
const NOW = Date.UTC(2026, 11, 15, 12, 0, 0);
const SCOPE = 'scope-declaration';
const FIRST_TEXT = 'We do not decide about private money.';
const SECOND_TEXT = 'We do not decide about selling vegetables.';
const NAME = 'Commercial use';

let db: Db;
let cleanup: () => void;
let ana: Ctx;
let marco: Ctx;
let first: { id: string; threadId: string };
let second: { id: string; threadId: string };

const propose = (about: Parameters<typeof proposeIn>[2], body?: string) =>
	proposeIn(db, ana, about, body);

function adopted(about: Parameters<typeof proposeIn>[2], body: string, more: Partial<FreezeInput>) {
	const thread = propose(about, body);
	const before = new Set(
		db
			.select()
			.from(definition)
			.all()
			.map((row) => row.id)
	);
	adoptIn(db, ana, thread.id, more);
	const made = db
		.select()
		.from(definition)
		.all()
		.find((row) => !before.has(row.id))!;
	return { id: made.id, threadId: thread.id };
}

const restrict = (id: string) =>
	db.update(definition).set({ visibility: 'restricted' }).where(eq(definition.id, id)).run();

beforeEach(() => {
	({ db, cleanup } = createTestDb());
	setDbForTests(db);
	({ ctx: ana } = seatCommunity(db, 'valle-verde', NOW));
	marco = seatMember(db, ana.community, 'member', NOW);
	first = adopted('2.2.3', FIRST_TEXT, { answers: [key('2.2.3')] });
	second = adopted('2.2.4', SECOND_TEXT, {
		answers: [key('2.2.4')],
		target: { kind: 'new', title: NAME }
	});
});

afterEach(() => {
	setDbForTests(null);
	cleanup();
});

describe('the artifact page', () => {
	const section = (ctx: Ctx) =>
		artifactDetail(ctx, SCOPE, { db }).sections.find((row) => row.key === OUT_OF_SCOPE)!;

	it('lists both with their clauses, and says which clause is open', () => {
		const found = section(marco);
		expect(found.definitions).toEqual([
			expect.objectContaining({ definitionId: first.id, refs: ['2.2.3'], status: 'adopted' }),
			expect.objectContaining({
				definitionId: second.id,
				title: NAME,
				refs: ['2.2.4'],
				status: 'adopted'
			})
		]);
		expect(found).toMatchObject({
			answered: false,
			partly: { answered: 2, countable: 3, open: ['2.2.5'] },
			startClause: key('2.2.5')
		});
		const { blockers, text } = artifactDetail(marco, SCOPE, { db });
		expect(blockers).toContainEqual(
			expect.objectContaining({ kind: 'open_clauses', sectionKey: OUT_OF_SCOPE, refs: ['2.2.5'] })
		);
		expect(blockers).not.toContainEqual(
			expect.objectContaining({ kind: 'missing', sectionKey: OUT_OF_SCOPE })
		);
		expect(text.flatMap((row) => row.answers.map((a) => [a.name, a.body]))).toEqual([
			[null, FIRST_TEXT],
			[NAME, SECOND_TEXT]
		]);
	});

	it('shows a member a restricted one with neither its name nor a link', () => {
		restrict(second.id);
		const detail = artifactDetail(marco, SCOPE, { db });
		expect(JSON.stringify(detail)).not.toContain(NAME);
		expect(JSON.stringify(detail)).not.toContain(SECOND_TEXT);
		expect(section(marco).definitions[1]).toMatchObject({
			definitionId: null,
			restricted: true,
			title: section(marco).title
		});
		expect(section(ana).definitions[1]).toMatchObject({ definitionId: second.id, title: NAME });
	});
});

describe('the artifact page’s way to what is open', () => {
	const offered = () =>
		artifactDetail(marco, SCOPE, { db }).sections.find((row) => row.key === OUT_OF_SCOPE)!;

	it('is the discussion already open about it, so nobody starts a second one', () => {
		expect(offered().discussionId).toBeNull();
		const open = propose('2.2.5');
		expect(offered().discussionId).toBe(open.id);
	});

	it('is not a discussion about what is answered', () => {
		propose({ kind: 'definition', definitionId: first.id });
		propose('2.2.4');
		expect(offered().discussionId).toBeNull();
	});
});

describe('the list of artifacts', () => {
	it('calls one begun as soon as it holds an adopted text', () => {
		const { artifacts, counts } = listArtifacts(marco, { db })!;
		const scope = artifacts.find((row) => row.key === SCOPE)!;
		expect(scope).toMatchObject({ answered: 0, started: true, complete: false });
		expect(artifacts.filter((row) => row.started)).toHaveLength(1);
		expect(counts.notStarted).toBe(counts.required - 1);
	});
});

describe('statuses', () => {
	it('shows each definition adopted and the section partly answered', () => {
		const { sections, definitions } = standardStatuses(marco, { db });
		expect(definitions.get(first.id)).toMatchObject({ status: 'adopted', rediscussed: false });
		expect(definitions.get(second.id)).toMatchObject({ status: 'adopted', rediscussed: false });
		expect(sections.get(OUT_OF_SCOPE)!.partly).toEqual({
			answered: 2,
			countable: 3,
			open: ['2.2.5']
		});
		expect(sections.get(OUT_OF_SCOPE)!.status).not.toBe('adopted');
	});

	it('marks only the definition a discussion is about', () => {
		openDiscussion(
			marco,
			{ title: 'Sell more?', about: { kind: 'definition', definitionId: second.id } },
			{ db }
		);
		// About a clause neither of them answers, so about neither of them.
		openDiscussion(
			marco,
			{ title: 'The rest', about: { kind: 'clause', clauseKey: key('2.2.5') } },
			{ db }
		);
		const { definitions } = standardStatuses(marco, { db });
		expect(definitions.get(first.id)).toMatchObject({ status: 'adopted', rediscussed: false });
		expect(definitions.get(second.id)).toMatchObject({ status: 'adopted', rediscussed: true });
	});
});

describe('the definition page', () => {
	it('lists its own discussion and not the other’s, and names the other', () => {
		const threads = (id: string) =>
			discussionsForDefinition(marco, id, { db }).map((thread) => thread.id);
		expect(threads(first.id)).toEqual([first.threadId]);
		expect(threads(second.id)).toEqual([second.threadId]);

		expect(sectionNeighbours(marco, first.id, { db })).toEqual([
			{ definitionId: second.id, title: NAME, refs: ['2.2.4'], adopted: true }
		]);
		restrict(second.id);
		expect(sectionNeighbours(marco, first.id, { db })).toEqual([]);
	});

	it('lists both definitions of a related section, each by its name', () => {
		const voluntary = adopted('3.6.1', 'Anyone may leave.', { answers: [key('3.6.1')] });
		const forced = adopted('3.6.3', 'Nobody is asked to leave without a hearing.', {
			answers: [key('3.6.3')]
		});
		adopted('3.6.3', 'A hearing is open.', {
			answers: [key('3.6.3')],
			target: { kind: 'new', title: 'Hearings' }
		});
		const related = relatedDefinitions(marco, voluntary.id, { db }).filter(
			(row) => row.sectionKey === 'exit-protocol.forced-exit'
		);
		expect(related).toHaveLength(2);
		expect(related.map((row) => row.definitionId)).toContain(forced.id);
		expect(related.map((row) => row.name)).toContain('Hearings');
	});
});

describe('the index', () => {
	it('lists both, each with its own name, version and references', () => {
		const rows = listDefinitions(marco, {}, { db });
		expect(rows.find((row) => row.id === first.id)).toMatchObject({
			refs: ['2.2.3'],
			version: 1,
			section: null
		});
		expect(rows.find((row) => row.id === second.id)).toMatchObject({
			title: NAME,
			refs: ['2.2.4'],
			version: 1,
			section: 'Explicitly Out of Scope'
		});
	});
});

describe('the Path', () => {
	const item = () => path(marco, { db }).find((row) => row.sectionKey === OUT_OF_SCOPE);

	it('keeps the section, names what is open, and starts there', () => {
		expect(item()).toMatchObject({
			stillOpen: ['2.2.5'],
			start: { sectionKey: OUT_OF_SCOPE, clauseKey: key('2.2.5') },
			discussionId: null
		});
	});

	it('offers a discussion about what is open, and not one about what is answered', () => {
		openDiscussion(
			marco,
			{ title: 'Sell more?', about: { kind: 'definition', definitionId: second.id } },
			{ db }
		);
		expect(item()!.discussionId).toBeNull();
		const rest = openDiscussion(
			marco,
			{ title: 'The rest', about: { kind: 'clause', clauseKey: key('2.2.5') } },
			{ db }
		);
		expect(item()!.discussionId).toBe(rest.id);
	});

	it('drops it once the last clause is answered', () => {
		adopted('2.2.5', 'Nor about what a member does at work.', {
			answers: [key('2.2.5')],
			target: { kind: 'new', title: 'Work outside' }
		});
		expect(item()).toBeUndefined();
	});

	it('offers the discussion opened on a draft nobody has adopted yet', () => {
		const sectionKey = 'scope-declaration.in-scope-assets';
		const draft = createDefinition(ana, { scope: 'standard', sectionKey }, { db });
		const about = openDiscussion(
			marco,
			{ title: 'What is ours', about: { kind: 'definition', definitionId: draft.id } },
			{ db }
		);
		expect(path(marco, { db }).find((row) => row.sectionKey === sectionKey)!.discussionId).toBe(
			about.id
		);
	});

	it('weighs the section by what is still open in it', () => {
		// One clause of three left, so it holds up less than an untouched section
		// with three, and it stops claiming to answer several.
		const untouched = path(marco, { db }).find(
			(row) =>
				view.countableClauses().filter((clause) => clause.owner === row.sectionKey).length === 3
		)!;
		expect(item()!.contributions.severity.points).toBeLessThan(
			untouched.contributions.severity.points
		);
		expect(item()!.contributions.severity.because).toBeNull();
	});

	it('says nothing is open where nobody has started', () => {
		expect(
			path(marco, { db })
				.filter((row) => row.sectionKey !== OUT_OF_SCOPE)
				.every((row) => row.stillOpen.length === 0)
		).toBe(true);
	});
});

describe('what leaves the community', () => {
	it('carries both texts with their decisions, and says what is open', () => {
		const markdown = artifactToMarkdown(renderArtifact(db, asSignedIn(marco), SCOPE)!);
		for (const part of [FIRST_TEXT, SECOND_TEXT, NAME, 'DEC-2026-001', 'DEC-2026-002', '2.2.5']) {
			expect(markdown).toContain(part);
		}
		expect(markdown).not.toContain('%');
	});

	it('prints the same in the PDF', () => {
		const html = printableHtml([renderArtifact(db, asSignedIn(marco), SCOPE)!], 'Valle Verde');
		for (const part of [FIRST_TEXT, SECOND_TEXT, NAME, 'DEC-2026-001', 'DEC-2026-002', '2.2.5']) {
			expect(html).toContain(part);
		}
	});

	it('shows the world the public one only, and does not call the other one’s clause open', () => {
		publish(ana, { type: 'definition', id: first.id }, { db });
		const audience = anonymousIn(ana.community.id);
		const rendered = renderArtifact(db, audience, SCOPE)!;
		const section = rendered.sections.find((row) => row.key === OUT_OF_SCOPE)!;
		expect(section.answers.map((answer) => answer.definitionId)).toEqual([first.id]);
		expect(section.open).toEqual(['2.2.5']);

		const mirrored = Object.values(mirrorFiles(db, audience, ana.community.id)).join('\n');
		for (const text of [artifactToMarkdown(rendered), mirrored]) {
			expect(text).toContain(FIRST_TEXT);
			expect(text).not.toContain(SECOND_TEXT);
			expect(text).not.toContain(NAME);
		}
	});

	it('names no clause as open where the section shows no text', () => {
		const audience = anonymousIn(ana.community.id);
		const section = renderArtifact(db, audience, SCOPE)!.sections.find(
			(row) => row.key === OUT_OF_SCOPE
		)!;
		expect(section).toMatchObject({ answers: [], open: [] });
	});
});

describe('search and the glossary', () => {
	const clause = (ctx: Ctx, ref: string) => {
		const words = view.clauseText(view.clauseByRef(ref)!, 'en').value;
		return lookup(ctx, words, { db }).clauses.find((row) => row.ref === ref)!;
	};

	it('names the definitions that answer a clause, and not the section’s others', () => {
		adopted('2.2.4', 'Nor about what members sell.', {
			answers: [key('2.2.4')],
			target: { kind: 'new', title: 'Stalls' }
		});
		expect(clause(marco, '2.2.4')).toMatchObject({
			answered: true,
			definitions: [{ title: NAME }, { title: 'Stalls' }]
		});
		expect(clause(marco, '2.2.5')).toMatchObject({ answered: false, definitions: [] });
	});

	it('says a clause is answered by a rule the reader cannot open, without naming it', () => {
		restrict(second.id);
		expect(clause(marco, '2.2.4')).toMatchObject({ answered: true, definitions: [] });
		expect(clause(ana, '2.2.4').definitions).toEqual([{ definitionId: second.id, title: NAME }]);
	});

	it('knows an optional clause is answered by a rule the reader cannot open', () => {
		const may = view.clauses.find(
			(row) => row.normativity === 'MAY' && row.disposition === 'defined_by_section' && row.owner
		)!;
		const made = adopted({ kind: 'section', sectionKey: may.owner! }, 'We may.', {
			answers: [may.key]
		});
		restrict(made.id);
		expect(clause(marco, may.ref)).toMatchObject({ answered: true, definitions: [] });
	});

	it('asks nobody to decide a clause that only explains', () => {
		const note = view.clauses.find((row) => row.normativity === 'INFORMATIVE' && row.owner)!;
		const found = clause(marco, note.ref);
		expect(found).toMatchObject({ answered: false, answerable: false });
		expect(clause(marco, '2.2.5').answerable).toBe(true);
	});

	it('shows every text for a term’s section, each with its own page', () => {
		const term = view.glossary.find((row) =>
			view.countableClauses().some((c) => c.owner === row.definedBy)
		)!;
		const owned = view.countableClauses().find((c) => c.owner === term.definedBy)!;
		const one = adopted({ kind: 'clause', clauseKey: owned.key }, 'Ours in short.', {
			answers: [owned.key]
		});
		const two = adopted({ kind: 'clause', clauseKey: owned.key }, 'Ours at length.', {
			answers: [owned.key],
			target: { kind: 'new', title: 'At length' }
		});
		expect(glossaryTerm(marco, term.key, { db })!.ours.map((row) => row.definitionId)).toEqual([
			one.id,
			two.id
		]);
		restrict(two.id);
		expect(glossaryTerm(marco, term.key, { db })!.ours.map((row) => row.body)).toEqual([
			'Ours in short.'
		]);
	});
});

describe('the name of a restricted definition', () => {
	it('is not in the checks every member reads', () => {
		restrict(second.id);
		const checks = layerChecks(marco, { db });
		expect(JSON.stringify(checks)).not.toContain(NAME);
		const listed = checks
			.find((layer) => layer.layer === 0)!
			.checks.find((check) => check.property === 'accessible')!.items;
		expect(listed.map((item) => item.title)).toContain('Explicitly Out of Scope');
	});

	it('is not in what the linter tells somebody repeating it', () => {
		const told = (id: string) =>
			adoptedElsewhere(db, ana.community.id).find((row) => row.body === id)!.title;
		expect(told(SECOND_TEXT)).toBe(NAME);
		restrict(second.id);
		expect(told(SECOND_TEXT)).toBe('Explicitly Out of Scope');
	});

	it('is not in an audit, whether it was restricted before or after', () => {
		const own = createDefinition(
			ana,
			{
				scope: 'local',
				title: 'The case of one family',
				layer: 4,
				purpose: 'Privacy',
				attach: { kind: 'rcos_artifact', artifactKey: SCOPE }
			},
			{ db }
		);
		const overdue = { reviewDueAt: new Date(NOW - 1000) };
		const { adoptedVersionId } = db
			.select()
			.from(definition)
			.where(eq(definition.id, first.id))
			.get()!;
		db.update(definition)
			.set({ ...overdue, adoptedVersionId })
			.where(eq(definition.id, own.id))
			.run();
		db.update(definition).set(overdue).where(eq(definition.id, second.id)).run();

		const read = () => JSON.stringify(listSelfAudits(marco, { db }));
		runSelfAudit(ana, { db });
		expect(read()).toContain(NAME);
		expect(read()).toContain('one family');

		restrict(second.id);
		restrict(own.id);
		expect(read()).not.toContain(NAME);
		expect(read()).not.toContain('one family');
		// And what is stored from here on does not hold it in the first place.
		expect(JSON.stringify(runSelfAudit(ana, { db }).snapshot)).not.toMatch(
			/Commercial use|one family/
		);
	});

	it('is not told either when the rule belongs to no section', () => {
		const own = createDefinition(
			ana,
			{
				scope: 'local',
				title: 'The case of one family',
				layer: 4,
				purpose: 'Privacy',
				attach: { kind: 'rcos_artifact', artifactKey: SCOPE }
			},
			{ db }
		);
		db.update(definition)
			.set({
				adoptedVersionId: db.select().from(definition).where(eq(definition.id, first.id)).get()!
					.adoptedVersionId,
				visibility: 'restricted'
			})
			.where(eq(definition.id, own.id))
			.run();
		expect(JSON.stringify(adoptedElsewhere(db, ana.community.id))).not.toContain('one family');
	});
});
