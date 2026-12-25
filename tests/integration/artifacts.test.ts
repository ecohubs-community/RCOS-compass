import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Ctx } from '../../src/lib/server/auth/guard.js';
import { newId } from '../../src/lib/server/db/id.js';
import { setDbForTests, type Db } from '../../src/lib/server/db/index.js';
import { decision } from '../../src/lib/server/db/schema/decisions.js';
import { communityArtifact, definition } from '../../src/lib/server/db/schema/definitions.js';
import { communityStandard } from '../../src/lib/server/db/schema/tenancy.js';
import { artifactDetail, listArtifacts } from '../../src/lib/server/services/artifacts.js';
import {
	artifactProgress,
	incompleteMandatoryArtifacts
} from '../../src/lib/server/services/completeness.js';
import { outwardClaim } from '../../src/lib/server/services/claim.js';
import {
	createDefinition,
	newDefinitionChoices
} from '../../src/lib/server/services/definitions.js';
import { addProposal, openDiscussion } from '../../src/lib/server/services/discussions.js';
import {
	publish,
	publishArtifact,
	withdrawArtifact
} from '../../src/lib/server/services/publishing.js';
import { createTestDb } from '../support/db.js';
import { freezeWholeSection } from '../support/freeze.js';
import { catchRefusal } from '../support/errors.js';
import { makeCommunity, makeMembership, makeUser } from '../support/factories.js';

/**
 * `provenance-ui` group 4: the artifact page's read, and publishing an artifact
 * as a decision — which the `publishing` and `decisions` specs required and the
 * code did not do.
 */
const NOW = Date.UTC(2026, 9, 2, 12, 0, 0);
const CHARTER = 'purpose-charter';
const PRIMARY = 'purpose-charter.primary-purpose';
const NON_GOALS = 'purpose-charter.non-goals-and-exclusions';

let db: Db;
let cleanup: () => void;
let ctx: Ctx;
let memberCtx: Ctx;

function seedCommunity(slug: string) {
	const community = makeCommunity(db, { slug });
	db.insert(communityStandard)
		.values({
			id: newId(),
			communityId: community.id,
			standardId: 'rcos-core',
			version: '0.1',
			status: 'active',
			adoptedAt: new Date(NOW),
			retiredAt: null
		})
		.run();
	const person = makeUser(db, { email: `steward-${slug}@example.org`, name: 'Ana' });
	const seat = makeMembership(db, community.id, person.id, { role: 'steward', isOwner: true });
	return { user: person, community, membership: seat, now: () => NOW } as Ctx;
}

beforeEach(() => {
	({ db, cleanup } = createTestDb());
	setDbForTests(db);
	ctx = seedCommunity('valle-verde');
	const person = makeUser(db, { email: 'lena@example.org', name: 'Lena' });
	memberCtx = {
		...ctx,
		user: person,
		membership: makeMembership(db, ctx.community.id, person.id, { role: 'member' })
	};
});

afterEach(() => {
	setDbForTests(null);
	cleanup();
});

let key = 0;
function adoptSection(sectionKey: string, on: Ctx = ctx) {
	const thread = openDiscussion(
		on,
		{ title: 'Thread', about: { kind: 'section', sectionKey } },
		{ db }
	);
	addProposal(on, { discussionId: thread.id, body: 'Our answer.' }, { db });
	freezeWholeSection(
		on,
		{
			discussionId: thread.id,
			idempotencyKey: `k-${(key += 1)}`,
			title: 'Decided',
			type: 'strategic',
			mechanism: 'consent'
		} as Parameters<typeof freezeWholeSection>[1],
		{ db }
	);
	return db.select().from(definition).where(eq(definition.sectionKey, sectionKey)).all().at(-1)!;
}
const decisions = () => db.select().from(decision).all();

describe('the artifact page', () => {
	it('lists every section, counts only those a community writes, and names what is missing', () => {
		const detail = artifactDetail(memberCtx, CHARTER, { db });
		expect(detail).toMatchObject({ answered: 0, authored: 3, percent: 0, complete: false });
		expect(
			detail.sections.find((s) => s.key === 'purpose-charter.ratification-record')
		).toMatchObject({
			counted: false,
			optional: false,
			disposition: 'filled_from_decision'
		});
		// Listed and writable, but RCOS-Core does not require it: never a gap.
		expect(detail.sections.find((s) => s.key === NON_GOALS)).toMatchObject({
			counted: false,
			optional: true,
			status: 'not_started'
		});
		expect(detail.blockers.filter((b) => b.kind === 'missing')).toHaveLength(3);
		expect(detail.blockers.map((b) => b.sectionKey)).not.toContain(NON_GOALS);
		expect(detail.publication).toBe('nothing_adopted');
	});

	it('lists the signature block as a record, never as a gap', () => {
		const signatures = 'membership-agreement.signatures';
		const detail = artifactDetail(memberCtx, 'membership-agreement', { db });
		// The page words the reason from this: a signature is not a decision.
		expect(detail.sections.find((s) => s.key === signatures)).toMatchObject({
			counted: false,
			optional: false,
			disposition: 'instance_record',
			definitions: []
		});
		expect([detail.answered, detail.authored]).toEqual([0, 6]);
		expect(detail.blockers.map((b) => b.sectionKey)).not.toContain(signatures);
	});

	it('counts what readiness counts, and shows the share of sections', () => {
		adoptSection(PRIMARY);
		const detail = artifactDetail(ctx, CHARTER, { db });
		const progress = artifactProgress(ctx, CHARTER, { db });
		expect([detail.answered, detail.authored]).toEqual([progress.answered, progress.authored]);
		expect(detail.percent).toBe(33);
		expect(detail.sections.find((s) => s.key === PRIMARY)).toMatchObject({ status: 'adopted' });
		// Adopted before the Decision Matrix: provisional, which costs compliance.
		expect(detail.blockers).toContainEqual(
			expect.objectContaining({ kind: 'provisional', sectionKey: PRIMARY })
		);
	});

	it('keeps local additions apart, and out of the count', () => {
		adoptSection(PRIMARY);
		createDefinition(
			memberCtx,
			{
				scope: 'local',
				title: 'Why we garden',
				layer: 0,
				attach: { kind: 'rcos_artifact', artifactKey: CHARTER }
			},
			{ db }
		);
		const detail = artifactDetail(ctx, CHARTER, { db });
		expect(detail.local.map((l) => l.title)).toEqual(['Why we garden']);
		expect([detail.answered, detail.authored]).toEqual([1, 3]);
	});

	it('adopts an optional section without moving the count', () => {
		adoptSection(NON_GOALS);
		const detail = artifactDetail(ctx, CHARTER, { db });
		expect([detail.answered, detail.authored]).toEqual([0, 3]);
		expect(detail.sections.find((s) => s.key === NON_GOALS)).toMatchObject({
			status: 'adopted',
			optional: true
		});
	});

	it('names a Layer 0 rule hidden from members as a blocker, and hides it from a member', () => {
		const row = adoptSection(PRIMARY);
		db.update(definition).set({ visibility: 'restricted' }).where(eq(definition.id, row.id)).run();
		const forSteward = artifactDetail(ctx, CHARTER, { db });
		expect(forSteward.blockers).toContainEqual(
			expect.objectContaining({ kind: 'restricted', sectionKey: PRIMARY, definitionId: row.id })
		);
		const forMember = artifactDetail(memberCtx, CHARTER, { db });
		expect(forMember.sections.find((s) => s.key === PRIMARY)).toMatchObject({
			definitions: [{ restricted: true, definitionId: null }]
		});
	});

	it('is not found for a key the standard does not have', () => {
		expect(catchRefusal(() => artifactDetail(ctx, 'nothing-like-this', { db }))?.status).toBe(404);
	});

	it('shows nothing another community adopted', () => {
		const other = seedCommunity('rio-claro');
		adoptSection(PRIMARY, other);
		expect(artifactDetail(ctx, CHARTER, { db }).answered).toBe(0);
	});
});

describe('publishing an artifact is a decision', () => {
	it('writes one decision with the next reference, and the history links to it', () => {
		adoptSection(PRIMARY);
		const before = decisions().length;
		publishArtifact(ctx, CHARTER, { db });

		const written = decisions();
		expect(written).toHaveLength(before + 1);
		const record = written.at(-1)!;
		expect(record).toMatchObject({
			seq: before + 1,
			ref: `DEC-2026-00${before + 1}`,
			title: 'Published Purpose Charter',
			type: 'operational',
			mechanism: 'steward act'
		});
		expect(record.proposalText).toContain('Primary Purpose — v1');
		const detail = artifactDetail(ctx, CHARTER, { db });
		expect(detail.publication).toBe('public');
		expect(detail.history).toEqual([
			expect.objectContaining({ published: true, ref: record.ref, by: 'Ana' })
		]);
	});

	it('writes nothing when it is already public, and a decision again when withdrawn', () => {
		adoptSection(PRIMARY);
		publishArtifact(ctx, CHARTER, { db });
		const after = decisions().length;
		publishArtifact(ctx, CHARTER, { db });
		expect(decisions()).toHaveLength(after);
		withdrawArtifact(ctx, CHARTER, { db });
		expect(decisions().at(-1)!.title).toBe('Withdrew Purpose Charter from public view');
		expect(artifactDetail(ctx, CHARTER, { db }).history.map((h) => h.published)).toEqual([
			false,
			true
		]);
	});

	it('takes no reference when it is refused part-way', () => {
		const primary = adoptSection(PRIMARY);
		adoptSection('purpose-charter.secondary-purposes');
		db.update(definition)
			.set({ visibility: 'restricted' })
			.where(eq(definition.id, primary.id))
			.run();
		const before = decisions().length;
		expect(catchRefusal(() => publishArtifact(ctx, CHARTER, { db }))?.status).toBe(409);
		expect(decisions()).toHaveLength(before);
		expect(
			db
				.select()
				.from(definition)
				.all()
				.filter((row) => row.visibility === 'world')
		).toHaveLength(0);
	});

	it('refuses a member, and an artifact with nothing adopted', () => {
		adoptSection(PRIMARY);
		expect(catchRefusal(() => publishArtifact(memberCtx, CHARTER, { db }))?.status).toBe(403);
		expect(catchRefusal(() => publishArtifact(ctx, 'scope-declaration', { db }))?.status).toBe(409);
	});

	it('records a community artifact published through the settings path too', () => {
		const id = newId();
		db.insert(communityArtifact)
			.values({
				id,
				communityId: ctx.community.id,
				title: 'Community Agreements',
				layer: null,
				kind: 'default',
				createdAt: new Date(NOW)
			})
			.run();
		publish(ctx, { type: 'artifact', id }, { db });
		expect(decisions().at(-1)!.title).toBe('Published Community Agreements');
	});
});

describe('the adopted text', () => {
	it('shows what was decided, under the section it answers', () => {
		adoptSection(PRIMARY);
		const { text } = artifactDetail(memberCtx, CHARTER, { db });

		expect(text.map((section) => [section.key, section.answers.map((a) => a.body)])).toEqual([
			[PRIMARY, ['Our answer.']]
		]);
		expect(text[0]!.answers[0]!.adopted.decisionRef).toMatch(/^DEC-/);
	});

	it('shows nothing for a section not yet decided', () => {
		expect(artifactDetail(memberCtx, CHARTER, { db }).text).toEqual([]);
	});

	it("keeps a restricted answer's words from a member who may not read them", () => {
		const row = adoptSection(PRIMARY);
		db.update(definition).set({ visibility: 'restricted' }).where(eq(definition.id, row.id)).run();

		expect(artifactDetail(memberCtx, CHARTER, { db }).text).toEqual([]);
		expect(artifactDetail(ctx, CHARTER, { db }).text.map((s) => s.key)).toEqual([PRIMARY]);
	});
});

describe('the Artifacts list', () => {
	it('follows the standard’s order in every language', () => {
		const layerOne = [
			'membership-state-registry',
			'onboarding-protocol',
			'membership-agreement',
			'exit-protocol'
		];
		const keys = (on: Ctx) =>
			listArtifacts(on, { db })!
				.artifacts.filter((a) => a.layer === 1)
				.map((a) => a.key);
		expect(keys(memberCtx)).toEqual(layerOne);
		// By title this list changed with the language it was read in.
		const german = { ...ctx.community, locale: 'de' };
		expect(keys({ ...memberCtx, community: german })).toEqual(layerOne);

		// The same order wherever artifacts are named: what is missing outwardly,
		// and what a local rule can be attached to.
		const everywhere = listArtifacts(ctx, { db })!.artifacts;
		expect(outwardClaim(ctx, { db })!.missing.map((a) => a.artifactKey)).toEqual(
			everywhere.filter((a) => a.mandatory).map((a) => a.key)
		);
		expect(newDefinitionChoices(ctx, { db }).artifacts.map((a) => a.key)).toEqual(
			everywhere.map((a) => a.key)
		);
	});

	it('counts required artifacts the way the sidebar does, and optional ones apart', () => {
		adoptSection(PRIMARY);
		const listed = listArtifacts(memberCtx, { db })!;
		const mandatory = listed.artifacts.filter((a) => a.mandatory).length;

		expect(listed.counts.required).toBe(mandatory);
		expect(listed.counts.optional).toBe(listed.artifacts.length - mandatory);
		expect(listed.counts.optional).toBeGreaterThan(0);
		// The sidebar: mandatory minus the incomplete mandatory ones.
		expect(listed.counts.complete).toBe(
			mandatory - incompleteMandatoryArtifacts(memberCtx, { db }).length
		);
	});
});
