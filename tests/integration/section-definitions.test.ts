import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Ctx } from '../../src/lib/server/auth/guard.js';
import { setDbForTests, type Db } from '../../src/lib/server/db/index.js';
import { decision, decisionClause } from '../../src/lib/server/db/schema/decisions.js';
import {
	clauseCoverage,
	definition,
	definitionVersion
} from '../../src/lib/server/db/schema/definitions.js';
import { discussion, post } from '../../src/lib/server/db/schema/discussions.js';
import { answeredSections, artifactProgress } from '../../src/lib/server/services/completeness.js';
import {
	freezeOptions,
	ratificationRecord,
	type FreezeInput
} from '../../src/lib/server/services/decisions.js';
import { createDefinition } from '../../src/lib/server/services/definitions.js';
import { addProposal } from '../../src/lib/server/services/discussions.js';
import { compliance, readiness } from '../../src/lib/server/services/readiness.js';
import { runSelfAudit, type AuditSnapshot } from '../../src/lib/server/services/self-audit.js';
import { createTestDb } from '../support/db.js';
import { catchRefusal } from '../support/errors.js';
import {
	adopt as adoptIn,
	key,
	keysOf,
	OUT_OF_SCOPE,
	propose as proposeIn,
	seatCommunity,
	seatMember,
	view
} from '../support/section.js';

/**
 * `openspec/changes/definitions-answer-clauses`: what a text answers is what a
 * steward confirmed, and a section may hold several of them. The freeze here is
 * always the real one — the bug this replaced was the freeze itself, recording
 * three answered requirements when a community had written about one.
 */
const NOW = Date.UTC(2026, 11, 15, 12, 0, 0);
const SCOPE = 'scope-declaration';
const NON_GOALS = 'purpose-charter.non-goals-and-exclusions';

let db: Db;
let cleanup: () => void;
let ctx: Ctx;
let standardId: string;

beforeEach(() => {
	({ db, cleanup } = createTestDb());
	setDbForTests(db);
	({ ctx, standardId } = seatCommunity(db, 'valle-verde', NOW));
});

afterEach(() => {
	setDbForTests(null);
	cleanup();
});

const propose = (about: Parameters<typeof proposeIn>[2], body?: string) =>
	proposeIn(db, ctx, about, body);
const adopt = (discussionId: string, more: Partial<FreezeInput> = {}) =>
	adoptIn(db, ctx, discussionId, more);
const thread = (id: string) => db.select().from(discussion).where(eq(discussion.id, id)).get()!;
const definitions = () => db.select().from(definition).all();
const coveredBy = (definitionId: string) =>
	db
		.select()
		.from(clauseCoverage)
		.where(eq(clauseCoverage.definitionId, definitionId))
		.all()
		.map((row) => row.clauseKey)
		.sort();
const answered = () => answeredSections(db, standardId).has(OUT_OF_SCOPE);
// A copy each time: readiness is memoised per request, and a `Ctx` is a request.
const satisfied = () => readiness({ ...ctx }, { db })!.satisfied;

/** The state every test about a second definition starts from. */
function firstAnswer(...refs: string[]) {
	const opened = propose('2.2.3');
	const made = adopt(opened.id, { answers: refs.map(key) });
	return { thread: opened, decision: made, definition: definitions()[0]! };
}

/** Nothing was written by a refused freeze: no row, no number, no link. */
function recordedNothing(run: () => unknown, discussionId: string, status: number) {
	const before = {
		decisions: db.select().from(decision).all().length,
		definitions: definitions().length,
		versions: db.select().from(definitionVersion).all().length,
		coverage: db.select().from(clauseCoverage).all().length
	};
	const refusal = catchRefusal(run);
	expect(refusal?.status).toBe(status);
	expect({
		decisions: db.select().from(decision).all().length,
		definitions: definitions().length,
		versions: db.select().from(definitionVersion).all().length,
		coverage: db.select().from(clauseCoverage).all().length
	}).toEqual(before);
	expect(thread(discussionId)).toMatchObject({ definitionId: null, status: 'open' });
	return refusal!;
}

describe('a text answers what the steward confirmed, and nothing else', () => {
	it('counts one clause of three, and leaves the section unanswered', () => {
		const made = adopt(propose('2.2.3').id, { answers: [key('2.2.3')] });

		expect(coveredBy(definitions()[0]!.id)).toEqual([key('2.2.3')]);
		expect(
			db
				.select()
				.from(decisionClause)
				.where(eq(decisionClause.decisionId, made.id))
				.all()
				.map((row) => row.ref)
		).toEqual(['2.2.3']);
		expect(satisfied()).toBe(1);
		expect(answered()).toBe(false);
	});

	it('refuses a freeze that confirms none, and one that names another section', () => {
		const opened = propose('2.2.3');
		for (const answers of [undefined, []]) {
			expect(recordedNothing(() => adopt(opened.id, { answers }), opened.id, 400).message).toMatch(
				/at least one/
			);
		}
		recordedNothing(
			() => adopt(opened.id, { answers: [key('2.2.3'), key('3.6.1')] }),
			opened.id,
			400
		);
		// The number none of those took is the first one recorded.
		expect(adopt(opened.id, { answers: [key('2.2.3')] }).seq).toBe(1);
	});

	it('refuses a member', () => {
		const opened = propose('2.2.3');
		const member = seatMember(db, ctx.community, 'member', NOW);
		recordedNothing(
			() => adoptIn(db, member, opened.id, { answers: [key('2.2.3')] }),
			opened.id,
			403
		);
		expect(catchRefusal(() => freezeOptions(member, thread(opened.id), { db }))?.status).toBe(403);
	});

	it('asks for nothing where the section owns no countable clause', () => {
		const opened = propose({ kind: 'section', sectionKey: NON_GOALS });
		expect(
			freezeOptions(ctx, thread(opened.id), { db })!.clauses.filter((c) => c.normativity === 'MUST')
		).toEqual([]);
		adopt(opened.id);
		expect(answeredSections(db, standardId).has(NON_GOALS)).toBe(true);
		expect(satisfied()).toBe(0);
	});

	it('asks for nothing about a rule of the community’s own, and moves no number', () => {
		const local = createDefinition(
			ctx,
			{
				scope: 'local',
				title: 'Quiet hours',
				layer: 1,
				attach: { kind: 'rcos_artifact', artifactKey: SCOPE }
			},
			{ db }
		);
		const opened = propose({ kind: 'definition', definitionId: local.id });
		expect(freezeOptions(ctx, thread(opened.id), { db })).toBeNull();
		adopt(opened.id);
		expect(satisfied()).toBe(0);
		expect(
			catchRefusal(() =>
				adopt(propose({ kind: 'definition', definitionId: local.id }).id, {
					answers: [key('2.2.3')]
				})
			)?.status
		).toBe(400);
	});

	it('gives one person’s double submit the same decision', () => {
		const opened = propose('2.2.3');
		const input = { answers: [key('2.2.3')], idempotencyKey: 'pressed-twice' };
		expect(adopt(opened.id, input).id).toBe(adopt(opened.id, input).id);
		expect(definitions()).toHaveLength(1);
	});
});

describe('what the form starts from', () => {
	it('ticks nothing for a new text, and lists every clause the section owns', () => {
		const asked = freezeOptions(ctx, thread(propose('2.2.4').id), { db })!;
		expect(asked).toMatchObject({ answers: [], ask: false, continues: null, existing: [] });
		expect(asked.clauses.map((clause) => clause.ref)).toEqual(['2.2.3', '2.2.4', '2.2.5']);
		expect(asked.clauses.every((clause) => clause.body.length > 0)).toBe(true);
	});

	it('ticks what the last version answers for a new one', () => {
		const { thread: opened } = firstAnswer('2.2.3');
		addProposal(ctx, { discussionId: opened.id, body: 'Said better.' }, { db });
		const asked = freezeOptions(ctx, thread(opened.id), { db })!;
		expect(asked.answers).toEqual([key('2.2.3')]);
		expect(asked).toMatchObject({ ask: false, continues: asked.section });
	});

	it('names who answers a clause already, and what could be overwritten', () => {
		const { definition: first } = firstAnswer('2.2.3');
		const asked = freezeOptions(ctx, thread(propose('2.2.4').id), { db })!;
		expect(asked.ask).toBe(true);
		expect(asked.answers).toEqual([]);
		expect(asked.existing).toEqual([
			{
				definitionId: first.id,
				name: asked.section,
				adopted: true,
				refs: ['2.2.3'],
				answers: [key('2.2.3')]
			}
		]);
		expect(asked.clauses.map((clause) => clause.answeredBy.map((by) => by.definitionId))).toEqual([
			[first.id],
			[],
			[]
		]);
	});
});

describe('adding a definition, or overwriting one', () => {
	it('adds one beside the first, which keeps its version, its decision and its clauses', () => {
		const { definition: first, decision: before } = firstAnswer('2.2.3');
		const opened = propose('2.2.4', 'We do not decide about selling.');
		const made = adopt(opened.id, {
			answers: [key('2.2.4')],
			target: { kind: 'new', title: ' Commercial use ' }
		});

		const second = definitions().find((row) => row.id !== first.id)!;
		expect(second).toMatchObject({ title: 'Commercial use', sectionKey: OUT_OF_SCOPE });
		expect(
			db
				.select()
				.from(definitionVersion)
				.where(eq(definitionVersion.id, second.adoptedVersionId!))
				.get()
		).toMatchObject({ n: 1, decisionId: made.id, body: 'We do not decide about selling.' });
		expect(definitions().find((row) => row.id === first.id)).toMatchObject({
			title: null,
			adoptedVersionId: first.adoptedVersionId
		});
		expect(db.select().from(decision).where(eq(decision.id, before.id)).get()!.status).toBe(
			'active'
		);
		expect(coveredBy(first.id)).toEqual([key('2.2.3')]);
		expect(coveredBy(second.id)).toEqual([key('2.2.4')]);
		expect(satisfied()).toBe(2);
	});

	it('overwrites the one chosen, and supersedes its decision', () => {
		const { definition: first, decision: before } = firstAnswer('2.2.3', '2.2.4');
		const made = adopt(propose('2.2.4').id, {
			answers: [key('2.2.3')],
			target: { kind: 'version', definitionId: first.id }
		});

		expect(definitions()).toHaveLength(1);
		expect(db.select().from(decision).where(eq(decision.id, before.id)).get()).toMatchObject({
			status: 'superseded',
			supersededById: made.id
		});
		// Fewer clauses than before: the one it no longer answers is open again.
		expect(coveredBy(first.id)).toEqual([key('2.2.3')]);
		expect(satisfied()).toBe(1);
	});

	it.each([
		['no choice at all', undefined, /another one or to overwrite/],
		['no name', { kind: 'new', title: '  ' }, /name/],
		['the section’s own name', { kind: 'new', title: 'explicitly out of scope' }, /name/]
	] as const)('is refused with %s', (_, target, message) => {
		firstAnswer('2.2.3');
		const opened = propose('2.2.4');
		expect(
			recordedNothing(() => adopt(opened.id, { answers: [key('2.2.4')], target }), opened.id, 400)
				.message
		).toMatch(message);
	});

	it('does not find a definition of another section, or of another community', () => {
		firstAnswer('2.2.3');
		adopt(propose('3.6.1').id, { answers: [key('3.6.1')] });
		const elsewhere = definitions().find((row) => row.sectionKey !== OUT_OF_SCOPE)!;

		const other = seatCommunity(db, 'other-place', NOW);
		adoptIn(db, other.ctx, proposeIn(db, other.ctx, '2.2.3').id, { answers: [key('2.2.3')] });
		const theirs = definitions().find((row) => row.communityId === other.ctx.community.id)!;

		const opened = propose('2.2.4');
		for (const { id } of [elsewhere, theirs]) {
			recordedNothing(
				() =>
					adopt(opened.id, {
						answers: [key('2.2.4')],
						target: { kind: 'version', definitionId: id }
					}),
				opened.id,
				404
			);
		}
	});

	it('asks nothing for the first one, which goes by the section’s name', () => {
		const opened = propose('2.2.3');
		expect(freezeOptions(ctx, thread(opened.id), { db })!.ask).toBe(false);
		adopt(opened.id, { answers: [key('2.2.3')] });
		expect(definitions()).toEqual([expect.objectContaining({ title: null })]);
	});
});

describe('a discussion stays with the definition it adopted', () => {
	it('adopts that definition’s next version the second time', () => {
		firstAnswer('2.2.3');
		const opened = propose('2.2.4');
		adopt(opened.id, {
			answers: [key('2.2.4')],
			target: { kind: 'new', title: 'Commercial use' }
		});
		const second = definitions().find((row) => row.title === 'Commercial use')!;
		expect(thread(opened.id).definitionId).toBe(second.id);

		addProposal(ctx, { discussionId: opened.id, body: 'Said better.' }, { db });
		adopt(opened.id, { answers: [key('2.2.4'), key('2.2.5')] });

		expect(definitions()).toHaveLength(2);
		expect(
			db
				.select()
				.from(definitionVersion)
				.where(eq(definitionVersion.definitionId, second.id))
				.all()
				.map((row) => row.n)
		).toEqual([1, 2]);
		expect(answered()).toBe(true);
	});

	/** A freeze as the form sends it: with what it was read from. */
	const opens = (id: string) => {
		const { basis } = freezeOptions(ctx, thread(id), { db })!;
		return (more: Partial<FreezeInput>) => () => adopt(id, { basis, ...more });
	};
	const refused = (submit: () => unknown) => {
		const before = { definitions: definitions(), decisions: db.select().from(decision).all() };
		expect(catchRefusal(submit)).toMatchObject({ status: 400 });
		expect({ definitions: definitions(), decisions: db.select().from(decision).all() }).toEqual(
			before
		);
	};
	/** A thread with two proposals, and the earlier one's id. */
	const twice = (ref: string) => {
		const { id } = propose(ref);
		const earlier = db.select().from(post).where(eq(post.discussionId, id)).get()!.id;
		addProposal(ctx, { discussionId: id, body: 'We do not decide about sales.' }, { db });
		return { id, earlier };
	};

	it('refuses to add where the discussion has overwritten the first one since', () => {
		firstAnswer('2.2.3');
		const first = definitions()[0]!;
		const { id, earlier } = twice('2.2.4');
		const submit = opens(id);
		adopt(id, {
			proposalPostId: earlier,
			answers: [key('2.2.3')],
			target: { kind: 'version', definitionId: first.id }
		});

		refused(submit({ answers: [key('2.2.4')], target: { kind: 'new', title: 'Commercial use' } }));
		expect(coveredBy(first.id)).toEqual([key('2.2.3')]);
	});

	it('refuses a first text where the discussion has adopted one since', () => {
		const { id, earlier } = twice('2.2.4');
		const submit = opens(id);
		adopt(id, { proposalPostId: earlier, answers: [key('2.2.3')] });

		refused(submit({ answers: [key('2.2.4')] }));
		// Read again, it is the next version of that one, and says so.
		expect(freezeOptions(ctx, thread(id), { db })).toMatchObject({
			continues: 'Explicitly Out of Scope',
			answers: [key('2.2.3')]
		});
		opens(id)({ answers: [key('2.2.4')] })();
		expect(coveredBy(definitions()[0]!.id)).toEqual([key('2.2.4')]);
	});

	it('refuses the next version of a text another discussion has changed since', () => {
		firstAnswer('2.2.3');
		const first = definitions()[0]!;
		const overwrite: FreezeInput['target'] = { kind: 'version', definitionId: first.id };
		const linked = propose({ kind: 'definition', definitionId: first.id }).id;
		const chosen = propose('2.2.3').id;
		const [next, again] = [opens(linked), opens(chosen)];
		adopt(propose('2.2.4').id, { answers: [key('2.2.3'), key('2.2.4')], target: overwrite });

		refused(next({ answers: [key('2.2.3')] }));
		refused(again({ answers: [key('2.2.3')], target: overwrite }));
		expect(coveredBy(first.id).sort()).toEqual([key('2.2.3'), key('2.2.4')].sort());
	});
});

describe('a section is answered when nothing it asks is open', () => {
	it('is answered by two definitions together', () => {
		firstAnswer('2.2.3');
		adopt(propose('2.2.4').id, {
			answers: [key('2.2.4'), key('2.2.5')],
			target: { kind: 'new', title: 'Commercial use' }
		});
		expect(answered()).toBe(true);
		expect(satisfied()).toBe(3);
	});

	it('counts a clause two definitions answer once', () => {
		firstAnswer('2.2.3');
		adopt(propose('2.2.3').id, {
			answers: [key('2.2.3')],
			target: { kind: 'new', title: 'Commercial use' }
		});
		expect(satisfied()).toBe(1);
		expect(answered()).toBe(false);
	});

	it('names the artifact as missing while one clause is open, and the audit names the clause', () => {
		const rest = view
			.requiredSectionsOf(SCOPE)
			.map((section) => section.key)
			.filter((sectionKey) => sectionKey !== OUT_OF_SCOPE);
		for (const sectionKey of rest) {
			adopt(propose({ kind: 'section', sectionKey }).id, { answers: keysOf(sectionKey) });
		}
		firstAnswer('2.2.3', '2.2.4');

		expect(artifactProgress(ctx, SCOPE, { db })).toMatchObject({
			complete: false,
			missing: [OUT_OF_SCOPE]
		});
		expect(compliance(ctx, { db })!.incompleteArtifacts.map((a) => a.artifactKey)).toContain(SCOPE);
		const snapshot = runSelfAudit(ctx, { db }).snapshot as AuditSnapshot;
		expect(snapshot.uncoveredClauses.map((clause) => clause.ref)).toContain('2.2.5');
		expect(snapshot.uncoveredClauses.map((clause) => clause.ref)).not.toContain('2.2.4');
	});

	it('takes the Ratification Record from the decision that answered the last clause', () => {
		const sections = view.requiredSectionsOf(SCOPE).map((section) => section.key);
		for (const sectionKey of sections.filter((s) => s !== OUT_OF_SCOPE)) {
			adopt(propose({ kind: 'section', sectionKey }).id, { answers: keysOf(sectionKey) });
		}
		firstAnswer('2.2.3', '2.2.4');
		expect(ratificationRecord(ctx, SCOPE, { db })).toBeNull();

		const last = adopt(propose('2.2.5').id, {
			answers: [key('2.2.5')],
			target: { kind: 'new', title: 'Commercial use' }
		});
		expect(ratificationRecord(ctx, SCOPE, { db })!.id).toBe(last.id);

		// A third rule in a section already answered completes nothing.
		adopt(propose('2.2.5').id, {
			answers: [key('2.2.5')],
			target: { kind: 'new', title: 'Borrowed tools' }
		});
		expect(ratificationRecord(ctx, SCOPE, { db })!.id).toBe(last.id);
	});

	it('reports each provisional answer and each one past its review date', () => {
		firstAnswer('2.2.3');
		adopt(propose('2.2.4').id, {
			answers: [key('2.2.4')],
			target: { kind: 'new', title: 'Commercial use' },
			reviewDueAt: NOW + 1000
		});
		const later = { ...ctx, now: () => NOW + 2000 } as Ctx;
		expect(compliance(later, { db })!.provisionalDefinitions).toBe(2);
		const snapshot = runSelfAudit(later, { db }).snapshot as AuditSnapshot;
		expect(snapshot.provisional.map((row) => row.title)).toEqual([
			'Explicitly Out of Scope',
			'Commercial use'
		]);
		expect(snapshot.pastReview.map((row) => row.title)).toEqual(['Commercial use']);
		// Past its review date it still answers.
		expect(readiness(later, { db })!.satisfied).toBe(2);
	});
});
