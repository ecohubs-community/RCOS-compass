import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Ctx } from '../../src/lib/server/auth/guard.js';
import { fixedClock } from '../../src/lib/server/clock.js';
import { newId } from '../../src/lib/server/db/id.js';
import { setDbForTests, type Db } from '../../src/lib/server/db/index.js';
import { communityStandard } from '../../src/lib/server/db/schema/tenancy.js';
import { gettingStarted, isNewMember, waitingOn } from '../../src/lib/server/services/dashboard.js';
import {
	addMessage,
	addProposal,
	openDiscussion
} from '../../src/lib/server/services/discussions.js';
import { inviteMember } from '../../src/lib/server/services/invitations.js';
import { turnOnJoinLink } from '../../src/lib/server/services/join-link.js';
import { requestToJoin } from '../../src/lib/server/services/join-requests.js';
import { listObjections, resolveObjection } from '../../src/lib/server/services/objections.js';
import { setRiskProfile } from '../../src/lib/server/services/risk-profile.js';
import { getStandard } from '../../src/lib/server/standard/index.js';
import { getVotingProvider } from '../../src/lib/server/voting/index.js';
import { createTestDb } from '../support/db.js';
import { freezeWholeSection } from '../support/freeze.js';
import { makeCommunity, makeMembership, makeUser } from '../support/factories.js';

/**
 * The dashboard's "Waiting on you", "Getting started" and welcome.
 * `openspec/changes/members-come-back`, `specs/dashboard`.
 */
const NOW = Date.UTC(2026, 10, 25, 12, 0, 0);
const DAY = 86_400_000;
const clause = getStandard('rcos-core', '0.1').countableClauses()[0]!;

let db: Db;
let cleanup: () => void;
let ana: Ctx;
let lena: Ctx;
let bruno: Ctx;

function seed(slug: string, emails: string[]): Ctx[] {
	const home = makeCommunity(db, { slug });
	db.insert(communityStandard)
		.values({
			id: newId(),
			communityId: home.id,
			standardId: 'rcos-core',
			version: '0.1',
			status: 'active',
			adoptedAt: new Date(NOW),
			retiredAt: null
		})
		.run();
	return emails.map((email, i) => {
		const person = makeUser(db, { email });
		const seat = makeMembership(db, home.id, person.id, {
			role: i === 0 ? 'steward' : 'member',
			isOwner: i === 0
		});
		return { user: person, community: home, membership: seat, now: () => NOW } satisfies Ctx;
	});
}

beforeEach(() => {
	({ db, cleanup } = createTestDb());
	setDbForTests(db);
	[ana, lena, bruno] = seed('valle-verde', [
		'ana@example.org',
		'lena@example.org',
		'bruno@example.org'
	]) as [Ctx, Ctx, Ctx];
});

afterEach(() => {
	setDbForTests(null);
	cleanup();
});

function tabled(title = 'Quiet hours') {
	const thread = openDiscussion(
		ana,
		{ title, about: { kind: 'clause', clauseKey: clause.key } },
		{ db }
	);
	const proposal = addProposal(ana, { discussionId: thread.id, body: 'Quiet after ten.' }, { db });
	return { thread, proposal };
}

const respond = (who: Ctx, proposalPostId: string, value: 'consent' | 'objection' | 'abstain') =>
	getVotingProvider().respond(
		who,
		{ proposalPostId, value, reason: value === 'objection' ? 'Too early.' : undefined },
		{ db }
	);

const titles = (items: { title: string }[]) => items.map((item) => item.title);

describe('what is waiting on a member', () => {
	it('lists a proposal nobody has answered yet, for every member', () => {
		tabled();
		for (const who of [ana, lena, bruno]) {
			expect(titles(waitingOn(who, { db }).respond)).toEqual(['Quiet hours']);
		}
	});

	it('stops listing it once the member has answered', () => {
		const { proposal } = tabled();
		respond(lena, proposal.id, 'consent');

		expect(waitingOn(lena, { db }).respond).toEqual([]);
		expect(titles(waitingOn(bruno, { db }).respond)).toEqual(['Quiet hours']);
	});

	it('does not list a round a member joined too late for', () => {
		const { proposal } = tabled();
		respond(lena, proposal.id, 'consent');
		const late = makeUser(db, { email: 'late@example.org' });
		const seat = makeMembership(db, ana.community.id, late.id, { role: 'member' });
		const newcomer = { user: late, community: ana.community, membership: seat, now: () => NOW };

		expect(waitingOn(newcomer, { db }).respond).toEqual([]);
	});

	it('does not list a round past its deadline', () => {
		const { proposal } = tabled();
		getVotingProvider().openRound(
			ana,
			{ proposalPostId: proposal.id, closesAt: NOW + DAY },
			{ db }
		);
		const later = { ...lena, now: () => NOW + 2 * DAY };

		expect(waitingOn(later, { db }).respond).toEqual([]);
	});

	it('names the version on the table and its deadline', () => {
		const { proposal } = tabled();
		getVotingProvider().openRound(
			ana,
			{ proposalPostId: proposal.id, closesAt: NOW + DAY },
			{ db }
		);

		expect(waitingOn(lena, { db }).respond).toEqual([
			expect.objectContaining({ title: 'Quiet hours', version: 1, closesAt: NOW + DAY })
		]);
	});

	it('drops a proposal once it is frozen', () => {
		const { thread } = tabled();
		freezeWholeSection(
			ana,
			{
				discussionId: thread.id,
				idempotencyKey: 'k1',
				title: 'Quiet hours',
				type: 'operational',
				mechanism: 'consent'
			},
			{ db }
		);

		expect(waitingOn(lena, { db }).respond).toEqual([]);
		expect(waitingOn(ana, { db }).record).toEqual([]);
	});
});

describe('what is ready to record', () => {
	it('lists a proposal everyone eligible has answered, for a steward only', () => {
		const { proposal } = tabled();
		for (const who of [ana, lena, bruno]) respond(who, proposal.id, 'consent');

		expect(titles(waitingOn(ana, { db }).record)).toEqual(['Quiet hours']);
		expect(waitingOn(lena, { db }).record).toEqual([]);
	});

	it('does not list one still waiting on somebody', () => {
		const { proposal } = tabled();
		respond(ana, proposal.id, 'consent');
		respond(lena, proposal.id, 'consent');

		expect(waitingOn(ana, { db }).record).toEqual([]);
	});

	it('does not list one with an unresolved objection, and does once it is addressed', () => {
		const { proposal } = tabled();
		respond(ana, proposal.id, 'consent');
		respond(lena, proposal.id, 'consent');
		respond(bruno, proposal.id, 'objection');
		expect(waitingOn(ana, { db }).record).toEqual([]);

		const [raised] = listObjections(ana, proposal.id, { db });
		resolveObjection(
			ana,
			{ objectionId: raised!.id, state: 'addressed', note: 'Moved to half past ten.' },
			{ db }
		);
		expect(titles(waitingOn(ana, { db }).record)).toEqual(['Quiet hours']);
	});

	it('lists a round whose deadline has passed', () => {
		const { proposal } = tabled();
		getVotingProvider().openRound(
			ana,
			{ proposalPostId: proposal.id, closesAt: NOW + DAY },
			{ db }
		);
		respond(lena, proposal.id, 'consent');

		expect(titles(waitingOn({ ...ana, now: () => NOW + 2 * DAY }, { db }).record)).toEqual([
			'Quiet hours'
		]);
	});
});

describe('join requests', () => {
	it('counts them for a steward and says nothing to a member', () => {
		const { token } = turnOnJoinLink(ana, { db });
		for (const email of ['a@example.org', 'b@example.org']) {
			requestToJoin(db, fixedClock(NOW), { token, userId: makeUser(db, { email }).id });
		}

		expect(waitingOn(ana, { db }).joinRequests).toBe(2);
		expect(waitingOn(lena, { db }).joinRequests).toBe(0);
	});
});

describe('another community', () => {
	it('lists nothing from it', () => {
		const [other] = seed('elsewhere', ['other@example.org']) as [Ctx];
		tabled();

		expect(waitingOn(other, { db })).toEqual({ respond: [], record: [], joinRequests: 0 });
	});
});

describe('getting started', () => {
	it('shows a steward three undone steps on day one', () => {
		const [alone] = seed('day-one', ['solo@example.org']) as [Ctx];
		expect(gettingStarted(alone, { db })).toEqual({
			described: false,
			invited: false,
			discussed: false
		});
	});

	it('ticks off what was done elsewhere', () => {
		const [alone] = seed('day-one', ['solo@example.org']) as [Ctx];
		setRiskProfile(alone, { holdsLand: true }, { db });
		inviteMember(alone, { email: 'friend@example.org', role: 'member' }, { db });

		expect(gettingStarted(alone, { db })).toEqual({
			described: true,
			invited: true,
			discussed: false
		});
	});

	it('goes away when all three are done', () => {
		setRiskProfile(ana, { holdsLand: false }, { db });
		tabled();
		expect(gettingStarted(ana, { db })).toBeNull();
	});

	it('goes away after the first decision, interview or not', () => {
		const { thread } = tabled();
		freezeWholeSection(
			ana,
			{
				discussionId: thread.id,
				idempotencyKey: 'k1',
				title: 'Quiet hours',
				type: 'operational',
				mechanism: 'consent'
			},
			{ db }
		);
		expect(gettingStarted(ana, { db })).toBeNull();
	});

	it('is never shown to a member', () => {
		expect(gettingStarted(lena, { db })).toBeNull();
	});
});

describe('the welcome', () => {
	it('greets a member who has not taken part', () => {
		expect(isNewMember(bruno, { db })).toBe(true);
	});

	it('stops after their first response', () => {
		const { proposal } = tabled();
		respond(bruno, proposal.id, 'abstain');
		expect(isNewMember(bruno, { db })).toBe(false);
	});

	it('stops after their first post', () => {
		const { thread } = tabled();
		addMessage(bruno, { discussionId: thread.id, body: 'Hello.' }, { db });
		expect(isNewMember(bruno, { db })).toBe(false);
	});

	it('is never shown to a steward', () => {
		const [alone] = seed('day-one', ['solo@example.org']) as [Ctx];
		expect(isNewMember(alone, { db })).toBe(false);
	});
});
