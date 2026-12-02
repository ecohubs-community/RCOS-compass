import { and, count, eq, gt, inArray, isNull, ne } from 'drizzle-orm';
import { ctxCan, requirePermission, type Ctx } from '../auth/guard.js';
import { getDb, type Db } from '../db/index.js';
import { decision } from '../db/schema/decisions.js';
import {
	consentEligible,
	consentResponse,
	consentRound,
	discussion,
	post
} from '../db/schema/discussions.js';
import { invitation, membership } from '../db/schema/tenancy.js';
import { listJoinRequests } from './join-requests.js';
import { countUnresolved } from './objections.js';
import { getRiskProfile } from './risk-profile.js';

/**
 * What the dashboard says is waiting, to whom, and what a new community or a
 * new member is shown first. `openspec/changes/members-come-back`.
 *
 * Every answer here is read from the records at the moment of asking. Nothing
 * is stored — not "seen", not "dismissed" — because a hint that keeps its own
 * state is a second record of the community that can disagree with the first
 * (`docs/03` §5 makes the same argument for definition status).
 */

export type WaitingItem = {
	discussionId: string;
	title: string;
	/** The version on the table. */
	version: number;
	/** When its round stops taking answers, if a steward set a deadline. */
	closesAt: number | null;
};

export type Waiting = {
	/** Proposals this member can still answer and has not. */
	respond: WaitingItem[];
	/** For someone who may freeze: proposals with nothing left to wait for. */
	record: WaitingItem[];
	/** For someone who may let people in: how many have asked. */
	joinRequests: number;
};

/**
 * What is waiting on the member reading the dashboard.
 *
 * **Respond.** The version on the table of each discussion still taking
 * answers, when this member may answer it and has not: its round is open,
 * within its deadline, and lists them as eligible without a response — or it has
 * no round yet, in which case any current member may answer and their answer
 * opens it. The author's own proposal is included: in consent the author says
 * whether they consent too.
 *
 * **Record.** Only for `decision.freeze`. A version not yet frozen whose round
 * has closed or heard from every eligible member, with no objection left
 * unresolved — or a discussion decided in a meeting and waiting to be written
 * down. The same facts the thread's rail reads, through the same columns, so the
 * dashboard cannot call ready what the thread does not.
 */
export function waitingOn(ctx: Ctx, options: { db?: Db } = {}): Waiting {
	requirePermission(ctx, 'discussion.read');
	const db = options.db ?? getDb();
	const now = ctx.now();
	const mayRecord = ctxCan(ctx, 'decision.freeze');

	const tabled = db
		.select({ thread: discussion, proposal: post })
		.from(discussion)
		.innerJoin(post, eq(post.id, discussion.currentProposalPostId))
		.where(
			and(
				eq(discussion.communityId, ctx.community.id),
				inArray(discussion.status, ['open', 'in_vote', 'decided_offline']),
				isNull(post.frozenDecisionId)
			)
		)
		.orderBy(discussion.lastActivityAt)
		.all()
		.reverse();
	if (tabled.length === 0)
		return { respond: [], record: [], joinRequests: joinRequestsFor(ctx, db) };

	const rounds = new Map(
		db
			.select()
			.from(consentRound)
			.where(
				inArray(
					consentRound.proposalPostId,
					tabled.map((row) => row.proposal.id)
				)
			)
			.all()
			.map((round) => [round.proposalPostId, round])
	);
	const roundIds = [...rounds.values()].map((round) => round.id);
	const eligible = tally(db, consentEligible, roundIds);
	const answered = tally(db, consentResponse, roundIds);
	const mine = new Set(
		roundIds.length === 0
			? []
			: db
					.select({ roundId: consentEligible.roundId })
					.from(consentEligible)
					.where(
						and(
							inArray(consentEligible.roundId, roundIds),
							eq(consentEligible.membershipId, ctx.membership.id)
						)
					)
					.all()
					.map((row) => row.roundId)
	);
	const mineAnswered = new Set(
		roundIds.length === 0
			? []
			: db
					.select({ roundId: consentResponse.roundId })
					.from(consentResponse)
					.where(
						and(
							inArray(consentResponse.roundId, roundIds),
							eq(consentResponse.membershipId, ctx.membership.id)
						)
					)
					.all()
					.map((row) => row.roundId)
	);

	const respond: WaitingItem[] = [];
	const record: WaitingItem[] = [];

	for (const { thread, proposal } of tabled) {
		const round = rounds.get(proposal.id);
		const item: WaitingItem = {
			discussionId: thread.id,
			title: thread.title,
			version: proposal.proposalVersion ?? 1,
			closesAt: round?.closesAt?.getTime() ?? null
		};

		if (thread.status === 'decided_offline') {
			if (mayRecord) record.push(item);
			continue;
		}

		// A round past its deadline is closed in all but the write, which the
		// next touch or the hourly sweep makes; a read must not call it open.
		const pastDeadline = round?.closesAt != null && round.closesAt.getTime() <= now;
		const taking = round !== undefined && round.status === 'open' && !pastDeadline;

		if (round === undefined || (taking && mine.has(round.id) && !mineAnswered.has(round.id))) {
			respond.push(item);
		}

		if (
			mayRecord &&
			round !== undefined &&
			(round.status === 'open' || round.status === 'closed')
		) {
			const heardFromAll = (answered.get(round.id) ?? 0) >= (eligible.get(round.id) ?? 0);
			const over = round.status === 'closed' || pastDeadline;
			if ((over || heardFromAll) && countUnresolved(db, proposal.id) === 0) record.push(item);
		}
	}

	return { respond, record, joinRequests: joinRequestsFor(ctx, db) };
}

function joinRequestsFor(ctx: Ctx, db: Db): number {
	return ctxCan(ctx, 'member.invite') ? listJoinRequests(ctx, { db }).length : 0;
}

/** Rows per round, for the eligibility and response tables alike. */
function tally(
	db: Db,
	table: typeof consentEligible | typeof consentResponse,
	roundIds: string[]
): Map<string, number> {
	if (roundIds.length === 0) return new Map();
	return new Map(
		db
			.select({ roundId: table.roundId, n: count() })
			.from(table)
			.where(inArray(table.roundId, roundIds))
			.groupBy(table.roundId)
			.all()
			.map((row) => [row.roundId, row.n])
	);
}

export type GettingStarted = {
	/** The five questions about the community are answered. */
	described: boolean;
	/** Somebody else is here, or has been asked. */
	invited: boolean;
	/** A discussion exists. */
	discussed: boolean;
};

/**
 * The three things a steward does on day one, while any is still undone.
 *
 * Null once all three are done, or once the community has recorded a decision:
 * a community that chose never to answer the interview has evidently started
 * anyway, and a block it cannot get rid of is one it learns to ignore — which
 * would teach it to ignore the dashboard. Null, too, for anyone who cannot
 * act on it.
 */
export function gettingStarted(ctx: Ctx, options: { db?: Db } = {}): GettingStarted | null {
	requirePermission(ctx, 'community.read');
	if (!ctxCan(ctx, 'settings.manage')) return null;
	const db = options.db ?? getDb();
	const communityId = ctx.community.id;

	const decided = db
		.select({ id: decision.id })
		.from(decision)
		.where(eq(decision.communityId, communityId))
		.limit(1)
		.get();
	if (decided) return null;

	const someoneElse = db
		.select({ id: membership.id })
		.from(membership)
		.where(
			and(
				eq(membership.communityId, communityId),
				isNull(membership.endedAt),
				ne(membership.id, ctx.membership.id)
			)
		)
		.limit(1)
		.get();
	const asked = db
		.select({ id: invitation.id })
		.from(invitation)
		.where(
			and(
				eq(invitation.communityId, communityId),
				isNull(invitation.acceptedAt),
				isNull(invitation.revokedAt),
				gt(invitation.expiresAt, new Date(ctx.now()))
			)
		)
		.limit(1)
		.get();
	const thread = db
		.select({ id: discussion.id })
		.from(discussion)
		.where(eq(discussion.communityId, communityId))
		.limit(1)
		.get();

	const steps: GettingStarted = {
		described: getRiskProfile(ctx, { db }) !== null,
		invited: someoneElse !== undefined || asked !== undefined,
		discussed: thread !== undefined
	};
	return steps.described && steps.invited && steps.discussed ? null : steps;
}

/**
 * A member who has not yet taken part here: no post, no response.
 *
 * Stewards are never "new" in this sense — they get `gettingStarted` instead,
 * and a welcome that explains what a member is asked to do would be the wrong
 * text for the person doing the asking.
 */
export function isNewMember(ctx: Ctx, options: { db?: Db } = {}): boolean {
	requirePermission(ctx, 'community.read');
	if (ctxCan(ctx, 'settings.manage')) return false;
	const db = options.db ?? getDb();

	const wrote = db
		.select({ id: post.id })
		.from(post)
		.innerJoin(discussion, eq(discussion.id, post.discussionId))
		.where(and(eq(discussion.communityId, ctx.community.id), eq(post.authorId, ctx.user.id)))
		.limit(1)
		.get();
	if (wrote) return false;

	const answered = db
		.select({ id: consentResponse.roundId })
		.from(consentResponse)
		.where(eq(consentResponse.membershipId, ctx.membership.id))
		.limit(1)
		.get();
	return answered === undefined;
}
