import type { Ctx } from '../../src/lib/server/auth/guard.js';
import { newId } from '../../src/lib/server/db/id.js';
import type { Db } from '../../src/lib/server/db/index.js';
import { communityStandard } from '../../src/lib/server/db/schema/tenancy.js';
import { freeze, type FreezeInput } from '../../src/lib/server/services/decisions.js';
import {
	addProposal,
	openDiscussion,
	type OpenDiscussion
} from '../../src/lib/server/services/discussions.js';
import { getStandard } from '../../src/lib/server/standard/index.js';
import { makeCommunity, makeMembership, makeUser } from './factories.js';

/**
 * A community that has adopted the standard, and the two acts every definition
 * goes through there. For `definitions-answer-clauses`: the freeze is the real
 * one, with what the steward ticked stated by the test and filled in by nobody.
 */
export const view = getStandard('rcos-core', '0.1');
/** Owns three required clauses: §2.2.3, §2.2.4 and §2.2.5. */
export const OUT_OF_SCOPE = 'scope-declaration.explicitly-out-of-scope';
export const key = (ref: string) => view.clauseByRef(ref)!.key;
export const keysOf = (sectionKey: string) =>
	view
		.countableClauses()
		.filter((clause) => clause.owner === sectionKey)
		.map((clause) => clause.key);

export type Seat = { ctx: Ctx; standardId: string };

export function seatCommunity(db: Db, slug: string, now: number): Seat {
	const community = makeCommunity(db, { slug });
	const standardId = newId();
	db.insert(communityStandard)
		.values({
			id: standardId,
			communityId: community.id,
			standardId: 'rcos-core',
			version: '0.1',
			status: 'active',
			adoptedAt: new Date(now),
			retiredAt: null
		})
		.run();
	return { ctx: seatMember(db, community, 'steward', now), standardId };
}

export function seatMember(
	db: Db,
	community: Ctx['community'],
	role: 'steward' | 'member',
	now: number
): Ctx {
	const user = makeUser(db, { name: role === 'steward' ? 'Ana' : 'Marco' });
	const membership = makeMembership(db, community.id, user.id, {
		role,
		isOwner: role === 'steward'
	});
	return { user, community, membership, now: () => now } as Ctx;
}

/** A discussion with a proposal in it, ready to be frozen. */
export function propose(
	db: Db,
	ctx: Ctx,
	about: string | OpenDiscussion['about'],
	body = 'We do not decide about private money.'
) {
	const thread = openDiscussion(
		ctx,
		{
			title: 'What we leave alone',
			about: typeof about === 'string' ? { kind: 'clause', clauseKey: key(about) } : about
		},
		{ db }
	);
	addProposal(ctx, { discussionId: thread.id, body }, { db });
	return thread;
}

export function adopt(db: Db, ctx: Ctx, discussionId: string, more: Partial<FreezeInput> = {}) {
	return freeze(
		ctx,
		{
			discussionId,
			idempotencyKey: newId(),
			title: 'What we leave alone',
			type: 'operational',
			mechanism: 'consent',
			...more
		},
		{ db }
	);
}
