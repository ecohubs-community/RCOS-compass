import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Ctx } from '../../src/lib/server/auth/guard.js';
import { fixedClock } from '../../src/lib/server/clock.js';
import type { Db } from '../../src/lib/server/db/index.js';
import { setDbForTests } from '../../src/lib/server/db/index.js';
import { community, invitation, membership } from '../../src/lib/server/db/schema/tenancy.js';
import { invitationLocale } from '../../src/lib/server/http/resolve-tenant.js';
import { auditEvent } from '../../src/lib/server/db/schema/tenancy.js';
import {
	INVITATION_TTL_MS,
	acceptInvitation,
	hashToken,
	INVITES_PER_STEWARD_PER_DAY,
	inspectInvitation,
	inviteMember,
	inviteMembers,
	listInvitations,
	resendInvitation,
	revokeInvitation
} from '../../src/lib/server/services/invitations.js';
import { catchRefusal } from '../support/errors.js';
import { createTestDb } from '../support/db.js';
import { makeCommunity, makeMembership, makeUser } from '../support/factories.js';

const START = Date.UTC(2026, 8, 2, 12, 0, 0);

let db: Db;
let cleanup: () => void;
let clock: ReturnType<typeof fixedClock>;
let ctx: Ctx;

beforeEach(() => {
	({ db, cleanup } = createTestDb());
	setDbForTests(db);
	clock = fixedClock(START);

	const steward = makeUser(db, { email: 'ana@example.org' });
	const c = makeCommunity(db, { slug: 'valle-verde' });
	const m = makeMembership(db, c.id, steward.id, { role: 'steward', isOwner: true });
	ctx = { user: steward, community: c, membership: m, now: clock.now };
});

afterEach(() => {
	setDbForTests(null);
	cleanup();
});

const invite = (email = 'marco@example.org') => inviteMember(ctx, { email }, { db });

describe('creating an invitation', () => {
	it('stores only a hash — the raw token exists in the email and nowhere else', () => {
		const { token } = invite();

		const rows = db.select().from(invitation).all();
		expect(rows).toHaveLength(1);
		expect(rows[0]!.tokenHash).toBe(hashToken(token));
		// A copy of the database must not let anyone join anything.
		const dump = JSON.stringify(rows);
		expect(dump).not.toContain(token);
	});

	it('normalises the address, so a differently-cased invite is the same invite', () => {
		invite('Marco@Example.ORG');
		expect(db.select().from(invitation).all()[0]!.email).toBe('marco@example.org');
	});

	it('expires after seven days', () => {
		const { invitation: row } = invite();
		expect(row.expiresAt.getTime()).toBe(START + INVITATION_TTL_MS);
	});

	it('supersedes a live invitation rather than accumulating them', () => {
		invite();
		invite();

		const live = db
			.select()
			.from(invitation)
			.all()
			.filter((r) => !r.revokedAt);
		expect(live).toHaveLength(1);
	});

	it('refuses to invite someone who is already a member', () => {
		const existing = makeUser(db, { email: 'already@example.org' });
		makeMembership(db, ctx.community.id, existing.id);
		expect(() => invite('already@example.org')).toThrow();
	});

	it('records an audit event naming the invited address and role', () => {
		invite();
		const events = db
			.select()
			.from(auditEvent)
			.where(eq(auditEvent.action, 'member.invited'))
			.all();
		expect(events).toHaveLength(1);
		expect(events[0]!.target).toBe('marco@example.org');
		expect(events[0]!.communityId).toBe(ctx.community.id);
	});

	it('is refused to a member', () => {
		const plain: Ctx = {
			...ctx,
			membership: { ...ctx.membership, role: 'member', isOwner: false }
		};
		expect(() => inviteMember(plain, { email: 'x@example.org' }, { db })).toThrow();
	});
});

describe('reading an invitation without consuming it', () => {
	const look = (token: string) => inspectInvitation(db, clock, token);

	it('names the community and the address it was sent to', () => {
		const { token } = invite();

		const view = look(token);

		expect(view.kind).toBe('open');
		if (view.kind !== 'open') return;
		expect(view.communitySlug).toBe('valle-verde');
		expect(view.email).toBe('marco@example.org');
		expect(view.role).toBe('member');
		expect(view.grantsOwner).toBe(false);
	});

	it('leaves the invitation usable — reading is not accepting', () => {
		const { token } = invite();
		look(token);
		look(token);

		const marco = makeUser(db, { email: 'marco@example.org' });
		// A mail client that prefetches the link, or a person who opens it twice,
		// must not spend the one use it has.
		expect(acceptInvitation(db, clock, { token, userId: marco.id }).kind).toBe('accepted');
	});

	it('says expired rather than unknown, so the screen can explain', () => {
		const { token } = invite();
		clock.advance(INVITATION_TTL_MS + 1);

		const view = look(token);

		expect(view.kind).toBe('expired');
		if (view.kind !== 'expired') return;
		// Named: whoever holds it needs to know who to ask for another.
		expect(view.communityName).toBeTruthy();
	});

	it('says already used once it has been', () => {
		const { token } = invite();
		const marco = makeUser(db, { email: 'marco@example.org' });
		acceptInvitation(db, clock, { token, userId: marco.id });

		expect(look(token).kind).toBe('already_used');
	});

	it('says already used for one that was revoked', () => {
		const { token, invitation: row } = invite();
		revokeInvitation(ctx, row.id, { db });

		// The holder is not told it was withdrawn. That is a fact about somebody
		// else's decision, and "this no longer works" is the whole of what they
		// need.
		expect(look(token).kind).toBe('already_used');
	});

	it('gives nothing away for a token that hashes to nothing', () => {
		expect(look('not-a-real-token')).toEqual({ kind: 'unknown' });
	});
});

describe('the language an invitation is read in', () => {
	const at = (path: string) =>
		invitationLocale(
			{ url: new URL(path, 'http://localhost') } as Parameters<typeof invitationLocale>[0],
			db,
			clock
		);

	beforeEach(() => {
		db.update(community).set({ locale: 'de' }).where(eq(community.id, ctx.community.id)).run();
	});

	it('is the community’s, from the hint the mailed link carries', () => {
		expect(at(`/invitations/${invite().token}?c=valle-verde`)).toBe('de');
	});

	it('stays the community’s at the bare path, as after signing in', () => {
		expect(at(`/invitations/${invite().token}`)).toBe('de');
	});

	it('is nobody’s for a link that names no open invitation', () => {
		const { token } = invite();
		clock.advance(INVITATION_TTL_MS);
		expect(at(`/invitations/${token}`)).toBeNull();
		expect(at('/invitations/no-such-token')).toBeNull();
		// A truncated escape from a pasted link must not fail the hook.
		expect(at('/invitations/%E0%A4%A')).toBeNull();
		expect(at('/join/anything')).toBeNull();
	});
});

describe('accepting an invitation', () => {
	const accept = (token: string, userId: string) => acceptInvitation(db, clock, { token, userId });

	it('creates the membership with the invited role', () => {
		const { token } = inviteMember(ctx, { email: 'marco@example.org', role: 'steward' }, { db });
		const marco = makeUser(db, { email: 'marco@example.org' });

		const result = accept(token, marco.id);

		expect(result.kind).toBe('accepted');
		const created = db.select().from(membership).where(eq(membership.userId, marco.id)).get();
		expect(created!.role).toBe('steward');
		expect(created!.isOwner).toBe(false);
	});

	it('refuses a second use', () => {
		const { token } = invite();
		const marco = makeUser(db, { email: 'marco@example.org' });
		accept(token, marco.id);

		expect(accept(token, marco.id).kind).toBe('already_used');
		expect(
			db
				.select()
				.from(membership)
				.all()
				.filter((m) => m.userId === marco.id)
		).toHaveLength(1);
	});

	it('refuses an address other than the one invited', () => {
		const { token } = invite();
		const someoneElse = makeUser(db, { email: 'lena@example.org' });

		// A forwarded email must not be a way into someone else's community.
		const result = accept(token, someoneElse.id);
		expect(result.kind).toBe('wrong_address');
		expect(
			db
				.select()
				.from(membership)
				.all()
				.filter((m) => m.userId === someoneElse.id)
		).toEqual([]);
	});

	it('refuses an expired invitation and says why', () => {
		const { token } = invite();
		const marco = makeUser(db, { email: 'marco@example.org' });

		clock.advance(INVITATION_TTL_MS + 1);
		expect(accept(token, marco.id).kind).toBe('expired');
	});

	it('refuses a revoked invitation', () => {
		const { token, invitation: row } = invite();
		revokeInvitation(ctx, row.id, { db });
		const marco = makeUser(db, { email: 'marco@example.org' });

		expect(accept(token, marco.id).kind).toBe('already_used');
	});

	it('refuses an unknown token without revealing anything', () => {
		const marco = makeUser(db, { email: 'marco@example.org' });
		expect(accept('not-a-real-token', marco.id).kind).toBe('unknown');
	});

	it('is idempotent under a race: two acceptances yield one membership', () => {
		const { token } = invite();
		const marco = makeUser(db, { email: 'marco@example.org' });

		const first = accept(token, marco.id);
		const second = accept(token, marco.id);

		expect(first.kind).toBe('accepted');
		expect(second.kind).toBe('already_used');
		expect(
			db
				.select()
				.from(membership)
				.all()
				.filter((m) => m.userId === marco.id)
		).toHaveLength(1);
	});

	it('records that the person joined', () => {
		const { token } = invite();
		const marco = makeUser(db, { email: 'marco@example.org' });
		accept(token, marco.id);

		const events = db.select().from(auditEvent).where(eq(auditEvent.action, 'member.joined')).all();
		expect(events).toHaveLength(1);
	});
});

describe('listing and revoking', () => {
	it('lists only invitations that have not been accepted', () => {
		invite('one@example.org');
		invite('two@example.org');
		expect(listInvitations(ctx, { db })).toHaveLength(2);
	});

	it('is refused to a member', () => {
		const plain: Ctx = {
			...ctx,
			membership: { ...ctx.membership, role: 'member', isOwner: false }
		};
		expect(() => listInvitations(plain, { db })).toThrow();
	});
});

describe('inviting a list from the member page', () => {
	const batch = (addresses: string, who: Ctx = ctx) =>
		inviteMembers(who, { addresses, role: 'member' }, { db });

	it('invites each address in a pasted list, as members, one invitation each', () => {
		const outcomes = batch('marco@example.org, sofia@example.org\ntomas@example.org');

		expect(outcomes.map((o) => [o.address, o.outcome])).toEqual([
			['marco@example.org', 'invited'],
			['sofia@example.org', 'invited'],
			['tomas@example.org', 'invited']
		]);
		const rows = listInvitations(ctx, { db });
		expect(rows.map((r) => r.email).sort()).toEqual([
			'marco@example.org',
			'sofia@example.org',
			'tomas@example.org'
		]);
		expect(rows.every((r) => r.role === 'member')).toBe(true);
	});

	it('reports a current member and a word that is not an address, and still invites the rest', () => {
		const existing = makeUser(db, { email: 'already@example.org' });
		makeMembership(db, ctx.community.id, existing.id);

		const outcomes = batch('already@example.org, marco, new@example.org');

		expect(outcomes.map((o) => [o.address, o.outcome])).toEqual([
			['already@example.org', 'already_member'],
			['marco', 'not_an_address'],
			['new@example.org', 'invited']
		]);
		expect(listInvitations(ctx, { db }).map((r) => r.email)).toEqual(['new@example.org']);
	});

	it('sends one invitation for the same address written twice in different case', () => {
		batch('Marco@Example.org, marco@example.org');
		expect(listInvitations(ctx, { db })).toHaveLength(1);
	});

	it('refuses 51 addresses and sends none', () => {
		const many = Array.from({ length: 51 }, (_, i) => `p${i}@example.org`).join(', ');
		expect(catchRefusal(() => batch(many))?.status).toBe(400);
		expect(db.select().from(invitation).all()).toHaveLength(0);
	});

	it('stops at the daily limit and says so for each address over it', () => {
		const first = Array.from({ length: 50 }, (_, i) => `a${i}@example.org`).join(', ');
		const second = Array.from({ length: 50 }, (_, i) => `b${i}@example.org`).join(', ');
		batch(first);
		batch(second);
		expect(listInvitations(ctx, { db })).toHaveLength(INVITES_PER_STEWARD_PER_DAY);

		const over = batch('late@example.org');
		expect(over).toEqual([{ address: 'late@example.org', outcome: 'limited' }]);
		expect(listInvitations(ctx, { db })).toHaveLength(INVITES_PER_STEWARD_PER_DAY);
	});

	it('does not spend the daily allowance on people who are already members', () => {
		const existing = makeUser(db, { email: 'already@example.org' });
		makeMembership(db, ctx.community.id, existing.id);
		for (let i = 0; i < 101; i += 1) batch('already@example.org');
		expect(batch('new@example.org')).toEqual([
			expect.objectContaining({ address: 'new@example.org', outcome: 'invited' })
		]);
	});

	it('is refused to a member', () => {
		const plain: Ctx = {
			...ctx,
			membership: { ...ctx.membership, role: 'member', isOwner: false }
		};
		expect(catchRefusal(() => batch('x@example.org', plain))?.status).toBe(403);
		expect(db.select().from(invitation).all()).toHaveLength(0);
	});
});

describe('resending an invitation', () => {
	it('replaces an expired invitation with a new one, and the old link stops working', () => {
		const { invitation: first, token: oldToken } = invite();
		clock.advance(INVITATION_TTL_MS + 1);
		expect(inspectInvitation(db, clock, oldToken).kind).toBe('expired');

		const { token: newToken } = resendInvitation({ ...ctx, now: clock.now }, first.id, { db });

		expect(inspectInvitation(db, clock, newToken).kind).toBe('open');
		expect(inspectInvitation(db, clock, oldToken).kind).toBe('already_used');
		expect(listInvitations(ctx, { db })).toHaveLength(1);
	});

	it('keeps the owner flag of the invitation it replaces', () => {
		const { invitation: owners } = inviteMember(
			ctx,
			{ email: 'next-owner@example.org', role: 'steward', grantsOwner: true },
			{ db }
		);
		const { invitation: again } = resendInvitation(ctx, owners.id, { db });
		expect(again.grantsOwner).toBe(true);
		expect(again.role).toBe('steward');
	});

	it('answers 404 for an invitation that was withdrawn', () => {
		const { invitation: row } = invite();
		revokeInvitation(ctx, row.id, { db });
		expect(catchRefusal(() => resendInvitation(ctx, row.id, { db }))?.status).toBe(404);
	});

	it('is refused to a member', () => {
		const { invitation: row } = invite();
		const plain: Ctx = {
			...ctx,
			membership: { ...ctx.membership, role: 'member', isOwner: false }
		};
		expect(catchRefusal(() => resendInvitation(plain, row.id, { db }))?.status).toBe(403);
	});
});
