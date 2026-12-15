import { fail, redirect } from '@sveltejs/kit';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { ctxCan } from '#lib/server/auth/guard.ts';
import { systemClock } from '#lib/server/clock.ts';
import { getDb } from '#lib/server/db/index.ts';
import { decision } from '#lib/server/db/schema/decisions.ts';
import type { Discussion } from '#lib/server/db/schema/discussions.ts';
import { enqueue } from '#lib/server/jobs/queue.ts';
import {
	freeze,
	freezeOptions,
	suggestedDecisionType,
	type FreezeChoice
} from '#lib/server/services/decisions.ts';
import { listMembers } from '#lib/server/services/members.ts';
import {
	addMessage,
	addProposal,
	deleteMessage,
	editMessage,
	restoreMessage,
	getDiscussion,
	listPostsWithAuthors,
	currentProposal,
	mentionDirectory,
	setCurrentProposal,
	takeOffline,
	threadGuide,
	threadRequirement
} from '#lib/server/services/discussions.ts';
import { listLabelledObjections, resolveObjection } from '#lib/server/services/objections.ts';
import {
	answerMove,
	listMoveRequests,
	requestMove,
	withdrawMove
} from '#lib/server/services/move-requests.ts';
import { interimRuleOf, passChecklist } from '#lib/shared/pass-checklist.ts';
import { timeZoneFor } from '#lib/time/zone.ts';
import { isArtifactComplete, DECISION_MATRIX } from '#lib/server/services/completeness.ts';
import { membershipLabel } from '#lib/server/services/person.ts';
import { parseMarkdown } from '#lib/server/markdown.ts';
import { allFindings, isCurrentShape } from '#lib/shared/linter.ts';
import { getVotingProvider } from '#lib/server/voting/index.ts';
import { aiAvailability } from '#lib/server/ai/run.ts';
import { draftProposalFromThread, summariseThread } from '#lib/server/ai/tasks/summarise-thread.ts';
import { listResponses, roundFor } from '#lib/server/voting/consent-round.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';
import { run } from '#lib/server/http/form-action.ts';
import { localDateTime, localMidnight } from '#lib/time/format.ts';
import { mentionsToNames, unresolvedMentions } from '#lib/shared/mentions.ts';

/**
 * One thread, one version on the table, and the freeze. UI spec §5.1, §4.6.
 *
 * The screen is two panes: the conversation on the left, and a rail on the right
 * showing exactly one proposal version — its text, the responses *to that
 * version*, its linter result, and a freeze that would adopt it. The version is
 * chosen with `?v=`, so it is linkable and the rail works with no JavaScript.
 *
 * That the rail follows a selection rather than always showing the newest is the
 * whole point. A community can vote v3 through, watch v4 draw objections, and
 * record v3 — and every number on screen has to belong to the version it is
 * shown beside, because the freeze quotes them into a register that keeps them
 * forever.
 */
export const load: PageServerLoad = ({ locals, params, url }) => {
	const ctx = locals.ctx!;
	const db = getDb();

	const thread = getDiscussion(ctx, params.id, { db });
	const posts = listPostsWithAuthors(ctx, params.id, { db });
	const proposals = posts.filter((entry) => entry.kind === 'proposal');

	/**
	 * The version on screen.
	 *
	 * An unknown or malformed `?v=` falls back to the version the community is
	 * being asked about rather than erroring: a stale link is a stale link, and an
	 * error page is a worse answer than the version the reader would have got
	 * anyway.
	 *
	 * The *current* version and not the newest. Those were the same thing until
	 * the question became movable; now a thread where a steward has put v3 back
	 * would otherwise open on v4 with the response form sitting on v3 — one
	 * screen disagreeing with itself about what is being decided.
	 */
	const asked = Number(url.searchParams.get('v') ?? '');
	const current =
		proposals.find((entry) => entry.id === thread.currentProposalPostId) ??
		proposals.at(-1) ??
		null;
	const selected = proposals.find((entry) => entry.proposalVersion === asked) ?? current;

	/** What a version's button says: never frozen, in force, or superseded. */
	const decisions = new Map(
		db
			.select()
			.from(decision)
			.where(eq(decision.communityId, ctx.community.id))
			.all()
			.map((row) => [row.id, row])
	);
	const frozenState = (frozenDecisionId: string | null) => {
		if (!frozenDecisionId) return { state: 'open' as const, ref: null };
		const found = decisions.get(frozenDecisionId);
		// Derived from the decision rather than stored on the post, so it cannot
		// drift from the decision it describes when a later freeze supersedes it.
		return {
			state: found?.status === 'superseded' ? ('superseded' as const) : ('in_force' as const),
			ref: found?.ref ?? null
		};
	};

	const round = selected ? roundFor(db, selected.id) : undefined;
	// Read once and used twice — for the list and for this reader's own answer.
	// It joins four tables, and this is the most-opened screen in the app.
	const roundResponses = round ? listResponses(ctx, round.id, { db }) : [];
	const roundTally = round ? getVotingProvider().tally(ctx, round.id, { db }) : null;

	/**
	 * The objection a revision is answering, from `?amend=` — in the URL like the
	 * mode, so Amend works with no JavaScript. Only an open one on this version.
	 */
	const amendId = url.searchParams.get('amend');
	const amending = (() => {
		if (!amendId || !selected) return null;
		const found = listLabelledObjections(ctx, selected.id, { db }).find(
			(objection) => objection.id === amendId && objection.state === 'open'
		);
		return found ? { id: found.id, raisedBy: found.raisedByLabel, reason: found.reason } : null;
	})();
	const inForce = thread.frozenDecisionId ? decisions.get(thread.frozenDecisionId) : undefined;

	/**
	 * What the previous version was told, so the rail can say it did not carry.
	 * "v2 held 5 consents — not carried, the text changed."
	 */
	const previous = selected
		? proposals[proposals.findIndex((entry) => entry.id === selected.id) - 1]
		: undefined;
	const previousRound = previous ? roundFor(db, previous.id) : undefined;
	const previousTally =
		previousRound && previous
			? {
					version: previous.proposalVersion,
					...getVotingProvider().tally(ctx, previousRound.id, { db })
				}
			: null;

	const requirement = threadRequirement(ctx, thread, { db });

	const mentions = mentionDirectory(
		ctx,
		posts.map((entry) => entry.body),
		{ db }
	);

	return {
		/** Two panes that scroll on their own, so the shell stops scrolling as one. */
		fullHeight: true,
		/**
		 * Which composer is open, from the URL rather than from component state.
		 *
		 * Writing a proposal and writing up a meeting are the two acts that produce
		 * everything the register later quotes. A member with no JavaScript could
		 * reach neither while the mode lived in a rune — the reply box was the only
		 * thing that rendered. `docs/01` §the-server-client-contract: the form works
		 * before the bundle arrives, or it does not work.
		 */
		mode:
			(['revise', 'meeting'] as const).find((m) => m === url.searchParams.get('mode')) ?? 'reply',
		/**
		 * The post the reply box is answering, from `?reply=` — in the URL for the
		 * same reason as the mode: a member with no JavaScript can still reply to
		 * somebody. Only a post the thread has, and only one that takes replies.
		 */
		/** The reader's own message being edited in place, from `?edit=`. */
		editing: url.searchParams.get('edit'),
		replyingTo: (() => {
			const asked = url.searchParams.get('reply');
			const found = posts.find(
				(entry) =>
					entry.id === asked &&
					entry.deletedAt === null &&
					(entry.kind === 'message' || entry.kind === 'response')
			);
			return found
				? {
						id: found.id,
						author: found.author.label,
						excerpt: found.body.length > 90 ? `${found.body.slice(0, 90).trimEnd()}…` : found.body
					}
				: null;
		})(),
		thread: {
			id: thread.id,
			title: thread.title,
			status: thread.status,
			origin: thread.origin,
			currentProposalPostId: thread.currentProposalPostId,
			decidedRef: inForce?.ref ?? null,
			decidedTitle: inForce?.title ?? null
		},
		/**
		 * The RCOS text this thread answers: the header's references, and the
		 * sheet each opens. Loaded with the page — a few clauses — so the sheet
		 * opens without a round trip.
		 */
		requirement,
		/**
		 * The decision type the freeze form starts on. RCOS §8.1.4 classes a
		 * change to Layer 0 — purpose, scope, invariants, identity — as
		 * constitutional; the form used to start every freeze on operational,
		 * including the community's Primary Purpose. A suggestion: the steward
		 * still chooses, and the service records what they submit.
		 */
		freezeType: suggestedDecisionType(requirement?.layer ?? null),
		/** What a proposal here should cover, and example answers. Compass's, not RCOS's. */
		guide: threadGuide(ctx, thread, { db }),
		/** Names for `@M-0142` in the thread, and who the composer can offer. */
		mentions,
		posts: posts.map((entry) => ({
			id: entry.id,
			kind: entry.kind,
			proposalVersion: entry.proposalVersion,
			revisionNote: entry.revisionNote,
			responseValue: entry.responseValue,
			subjectPostId: entry.subjectPostId,
			replyToPostId: entry.replyToPostId,
			subjectVersion: entry.subjectVersion,
			/** The reader's own post: they may edit or delete it if it is a message. */
			mine: entry.authorId === ctx.user.id,
			deleted: entry.deletedAt !== null,
			editedAt: entry.editedAt?.getTime() ?? null,
			/**
			 * The reader's own message as they would edit it — mentions as names,
			 * not numbers. Only their own: nobody edits anybody else's words.
			 */
			editable:
				entry.kind === 'message' && entry.authorId === ctx.user.id
					? mentionsToNames(entry.body, mentions.members)
					: null,
			objectionState: entry.objectionState,
			/**
			 * "@Ana" that reached nobody because two members are called Ana — told
			 * to the author, under their own post, until they edit it.
			 */
			unmentioned:
				entry.authorId === ctx.user.id ? unresolvedMentions(entry.body, mentions.members) : [],
			author: entry.author,
			body: parseMarkdown(entry.body),
			createdAt: entry.createdAt.getTime(),
			/**
			 * What the linter said about a version when it was written, in one
			 * line: the thread's card says whether there is anything to look at,
			 * and the panel beside it has the detail.
			 */
			lint:
				entry.kind === 'proposal' && isCurrentShape(entry.linterResult)
					? {
							clean: entry.linterResult.clean,
							findings: allFindings(entry.linterResult).filter(
								(finding) => finding.severity !== 'ok'
							).length,
							ranAt: entry.linterResult.ranAt
						}
					: null,
			...frozenState(entry.frozenDecisionId)
		})),
		versions: proposals.map((entry) => ({
			id: entry.id,
			version: entry.proposalVersion,
			isCurrent: entry.id === current?.id,
			...frozenState(entry.frozenDecisionId)
		})),
		proposal: selected && {
			id: selected.id,
			version: selected.proposalVersion,
			author: selected.author,
			createdAt: selected.createdAt.getTime(),
			/** The text as the revise box starts from it — mentions as names. */
			raw: mentionsToNames(selected.body, mentions.members),
			body: parseMarkdown(selected.body),
			unmentioned:
				selected.authorId === ctx.user.id
					? unresolvedMentions(selected.body, mentions.members)
					: [],
			/**
			 * Whether this version is the one being asked about — which is what
			 * every caller of `isLatest` has always meant, back when the two could
			 * not differ. The rail gates the response form on it.
			 */
			isCurrent: selected.id === current?.id,
			isLatest: selected.id === proposals.at(-1)?.id,
			...frozenState(selected.frozenDecisionId),
			/**
			 * Advice on the text that would be adopted, never a gate on adopting it
			 * — and read from what was stored when the version was written, not run
			 * again now. This was the only place in the codebase that linted on a
			 * page load, which meant the panel's verdict could change under a reader
			 * without anybody touching the text.
			 */
			linter: isCurrentShape(selected.linterResult) ? selected.linterResult : null,
			objections: listLabelledObjections(ctx, selected.id, { db }).map((objection) => ({
				id: objection.id,
				reason: objection.reason,
				state: objection.state,
				raisedAt: objection.raisedAt.getTime(),
				/** Who said it — the erased placeholder if they were erased. */
				raisedBy: objection.raisedByLabel,
				/** The reader raised it, so the panel offers them Withdraw. */
				mine: objection.mine,
				resolvedBy: objection.resolvedByLabel,
				resolvedAt: objection.resolvedAt?.getTime() ?? null,
				resolutionNote: objection.resolutionNote,
				/** The thread post that said it, so the panel can reply to it. */
				postId: objection.postId
			}))
		},
		/**
		 * The version before this one, so a reader can see what a revision did to
		 * the words they had already agreed to.
		 */
		comparison:
			previous && selected && url.searchParams.get('compare') === '1'
				? { fromVersion: previous.proposalVersion, from: previous.body, to: selected.body }
				: null,
		previousVersion: previous?.proposalVersion ?? null,
		/**
		 * The later version, when the reader is looking at an older one.
		 *
		 * Genuinely *newest*, not *current*: this warns a reader that something
		 * newer than what they are reading exists, which is true whether or not
		 * the community has moved the question to it.
		 */
		laterVersion:
			selected && selected.id !== proposals.at(-1)?.id ? proposals.at(-1)!.proposalVersion : null,
		/** Which version answers, so the rail can mark it and gate the form on it. */
		currentVersion: current?.proposalVersion ?? null,
		round: round && {
			id: round.id,
			status: round.status,
			openedAt: round.openedAt.getTime(),
			closesAt: round.closesAt?.getTime() ?? null,
			tally: roundTally!,
			/**
			 * What it takes to pass, from the same tally the bar is drawn from, so
			 * the two cannot disagree (D8). Shown again on the freeze form.
			 */
			checklist: passChecklist({
				...roundTally!,
				openedAt: round.openedAt.getTime(),
				now: ctx.now(),
				rule: interimRuleOf(ctx.community)
			}),
			responses: roundResponses,
			/**
			 * What this reader already said, if anything.
			 *
			 * The three buttons are offered whether or not you have answered, and
			 * answering again replaces your answer rather than adding a second one
			 * (`consent_response` is unique per round and member). Without this the
			 * screen never says which of the three you chose, so consenting and
			 * then objecting reads as casting two votes — and a member who cannot
			 * see their own answer cannot tell whether changing it worked.
			 */
			mine: roundResponses.find((entry) => entry.membershipId === ctx.membership.id) ?? null
		},
		previousTally,
		amending,
		/** Every request to put a version back, keyed for the thread's posts. */
		moveRequests: listMoveRequests(ctx, params.id, { db }),
		/** The community's interim rule, which the checklist is measured against. */
		rule: interimRuleOf(ctx.community),
		/**
		 * Every version's round, for the thread.
		 *
		 * The rail shows one version; the thread shows the whole argument, and
		 * each version that was answered gets a block there holding its answers
		 * and the reasons given with them — a conversation of its own, placed
		 * where the round opened. Read per version because a thread has a handful
		 * of them, and each block must carry the tally of *its* version.
		 */
		rounds: proposals.flatMap((entry) => {
			const found = entry.id === selected?.id ? round : roundFor(db, entry.id);
			if (!found) return [];
			const responses =
				entry.id === selected?.id ? roundResponses : listResponses(ctx, found.id, { db });
			if (responses.length === 0) return [];
			return [
				{
					proposalPostId: entry.id,
					version: entry.proposalVersion,
					isCurrent: entry.id === current?.id,
					status: found.status,
					openedAt: found.openedAt.getTime(),
					tally: getVotingProvider().tally(ctx, found.id, { db }),
					responses: responses.map((response) => ({
						value: response.value,
						who: response.who,
						initials: response.initials,
						reasonPostId: response.reasonPostId,
						respondedAt: response.respondedAt
					}))
				}
			];
		}),
		/**
		 * Whether the two thread suggestions can be offered.
		 *
		 * Not run here. Each costs a member a task from their daily allowance, and
		 * spending that because somebody opened a page would empty an allowance
		 * nobody chose to use.
		 */
		assist: aiAvailability(ctx, { db }) === null,
		can: {
			comment: ctxCan(ctx, 'discussion.comment'),
			propose: ctxCan(ctx, 'proposal.create'),
			freeze: ctxCan(ctx, 'decision.freeze'),
			respond: ctxCan(ctx, 'consent.respond'),
			setCurrent: ctxCan(ctx, 'proposal.set_current'),
			setClosing: ctxCan(ctx, 'consent.open'),
			resolveObjection: ctxCan(ctx, 'objection.resolve'),
			requestMove: ctxCan(ctx, 'proposal.request_move')
		},
		// Told before the modal is confirmed, not after (UI spec §5.1).
		wouldBeProvisional: !isArtifactComplete(ctx, DECISION_MATRIX, { db }),
		/** Minted per render, so one person's double submit is one decision. */
		idempotencyKey: randomUUID(),
		freezeOpen: url.searchParams.get('freeze') === '1',
		/**
		 * The clauses the text could answer, and the definitions already there.
		 * Only for someone who can freeze: it names restricted definitions too.
		 */
		freezeOptions: ctxCan(ctx, 'decision.freeze') ? freezeOptions(ctx, thread, { db }) : null,
		/**
		 * Who may be recorded as present: every current member, not only those
		 * who answered. Only for someone who can freeze — nobody else sees the
		 * form, and the list is not needed to read a thread.
		 */
		members: ctxCan(ctx, 'decision.freeze')
			? listMembers(ctx).map(({ membershipId, name }) => ({ membershipId, name }))
			: []
	};
};

export const actions: Actions = {
	comment: async (event) => {
		const form = await event.request.formData();
		const outcome = await run('comment', () =>
			addMessage(
				event.locals.ctx!,
				{
					discussionId: event.params.id,
					body: String(form.get('body') ?? ''),
					replyToPostId: String(form.get('replyTo') ?? '') || null
				},
				{ db: getDb() }
			)
		);
		if ('status' in outcome) return outcome;

		// To the post just written, on the version the writer was reading: that
		// ends the reply (the `?reply=` goes) and brings a reply filed inside a
		// collapsed card into view.
		const { id } = outcome.result as { id: string };
		redirect(303, backTo(event, form, id));
	},

	/**
	 * Change, delete or restore one's own message. Each ends on the message, on
	 * the version the author was reading, and out of the editor.
	 */
	edit: async (event) => {
		const form = await event.request.formData();
		const postId = String(form.get('postId') ?? '');
		const outcome = await run('edit', () =>
			editMessage(
				event.locals.ctx!,
				{ discussionId: event.params.id, postId, body: String(form.get('body') ?? '') },
				{ db: getDb() }
			)
		);
		if ('status' in outcome) return outcome;
		redirect(303, backTo(event, form, postId));
	},

	delete: async (event) => {
		const form = await event.request.formData();
		const postId = String(form.get('postId') ?? '');
		const outcome = await run('delete', () =>
			deleteMessage(event.locals.ctx!, { discussionId: event.params.id, postId }, { db: getDb() })
		);
		if ('status' in outcome) return outcome;
		redirect(303, backTo(event, form, postId));
	},

	restore: async (event) => {
		const form = await event.request.formData();
		const postId = String(form.get('postId') ?? '');
		const outcome = await run('restore', () =>
			restoreMessage(event.locals.ctx!, { discussionId: event.params.id, postId }, { db: getDb() })
		);
		if ('status' in outcome) return outcome;
		redirect(303, backTo(event, form, postId));
	},

	propose: async (event) => {
		const form = await event.request.formData();
		const outcome = await run('propose', () =>
			addProposal(
				event.locals.ctx!,
				{
					discussionId: event.params.id,
					body: String(form.get('body') ?? ''),
					revisionNote: String(form.get('revisionNote') ?? '') || null
				},
				{ db: getDb() }
			)
		);
		if ('status' in outcome) return outcome;

		/**
		 * Land on the version that was just written.
		 *
		 * The composer is reached at `?v=3&mode=revise`, and without this the
		 * reader would still be pinned to v3 while v4 is now the text on the
		 * table — looking at an old version, with a banner telling them so, right
		 * after writing the new one.
		 */
		const written = outcome.result as { proposalVersion: number | null };
		redirect(
			303,
			`/c/${event.params.slug}/discussions/${event.params.id}?v=${written.proposalVersion}`
		);
	},

	offline: async (event) => {
		const form = await event.request.formData();
		const outcome = await run('offline', () =>
			takeOffline(
				event.locals.ctx!,
				{
					discussionId: event.params.id,
					summary: String(form.get('summary') ?? ''),
					proposal: String(form.get('proposal') ?? '')
				},
				{ db: getDb() }
			)
		);
		if ('status' in outcome) return outcome;

		// Same reason as `propose`: a meeting that produced a version should have
		// the rail showing it. One that produced none leaves the rail where it was.
		const { proposal } = outcome.result as {
			proposal: { proposalVersion: number | null } | null;
		};
		const thread = `/c/${event.params.slug}/discussions/${event.params.id}`;
		redirect(303, proposal ? `${thread}?v=${proposal.proposalVersion}` : thread);
	},

	/**
	 * Ask for a summary of the thread, or for the rule it is reaching for.
	 *
	 * Neither writes anything. What comes back is text in a box a member edits and
	 * submits under their own name — `docs/00`: a model drafts, structures,
	 * questions and maps, and never adopts. With no provider the button is not
	 * offered, and this action still refuses rather than guessing.
	 */
	suggest: async (event) => {
		const ctx = event.locals.ctx!;
		const db = getDb();
		const form = await event.request.formData();
		const kind = String(form.get('kind') ?? 'summary');

		// A deleted message is not part of what the thread says any more — not
		// even the author's own, which only they can still see.
		const posts = listPostsWithAuthors(ctx, event.params.id, { db })
			.filter((entry) => entry.deletedAt === null)
			.map((entry) => ({ kind: entry.kind, body: entry.body }));
		if (posts.length === 0) {
			return fail(409, { step: 'suggest', error: 'There is nothing here to read yet.' });
		}

		const outcome =
			kind === 'draft'
				? await draftProposalFromThread(ctx, posts, { db })
				: await summariseThread(ctx, posts, { db });

		if (outcome.text === null) {
			return fail(409, {
				step: 'suggest',
				error: outcome.result.ok
					? 'The suggestion did not come back in a usable form. Nothing was changed.'
					: outcome.result.reason
			});
		}

		// Returned, never posted: it lands in a field with a Send button beside it.
		return { step: 'suggest', suggestion: outcome.text, suggestionKind: kind };
	},

	/**
	 * Put an earlier version back on the table.
	 *
	 * A form like every other act here, so it works before the bundle does. The
	 * redirect lands on the version that is now the question, because that is the
	 * screen the steward was asking for.
	 */
	setCurrent: async (event) => {
		const form = await event.request.formData();
		const outcome = await run('setCurrent', () =>
			setCurrentProposal(
				event.locals.ctx!,
				{
					discussionId: event.params.id,
					proposalPostId: String(form.get('proposalPostId') ?? ''),
					reason: String(form.get('reason') ?? '') || null
				},
				{ db: getDb() }
			)
		);
		if ('status' in outcome) return outcome;

		// The version number, and nothing else. Reading the whole thread for it
		// resolved a person label per post and threw all of them away.
		const moved = outcome.result as Discussion;
		const version = currentProposal(moved, { db: getDb() })?.proposalVersion;
		redirect(303, `/c/${event.params.slug}/discussions/${event.params.id}?v=${version ?? ''}`);
	},

	/**
	 * Addressed or overruled with a note, or withdrawn by the person who raised
	 * it. The service decides who may do which; this only refuses a state that
	 * is none of the three.
	 */
	resolveObjection: async (event) => {
		const form = await event.request.formData();
		const state = String(form.get('state') ?? '');
		if (state !== 'addressed' && state !== 'overruled' && state !== 'withdrawn') {
			return fail(400, { step: 'object', error: 'Choose addressed or overruled.' });
		}
		return run('object', () =>
			resolveObjection(
				event.locals.ctx!,
				{
					objectionId: String(form.get('objectionId') ?? ''),
					state,
					note: String(form.get('note') ?? '')
				},
				{ db: getDb() }
			)
		);
	},

	/**
	 * When the round on the version being asked about closes. The field is a
	 * wall-clock time in the steward's own zone — the zone the page shows them
	 * times in, and names beside the field.
	 */
	setClosing: async (event) => {
		const ctx = event.locals.ctx!;
		const form = await event.request.formData();
		const closesAt = localDateTime(
			String(form.get('closesAt') ?? '').trim(),
			timeZoneFor(ctx.user, ctx.community)
		);
		if (closesAt === null) {
			return fail(400, { step: 'closing', error: 'Choose a date and a time.' });
		}
		return run('closing', () =>
			getVotingProvider().setClosing(
				ctx,
				{ proposalPostId: String(form.get('proposalPostId') ?? ''), closesAt },
				{ db: getDb() }
			)
		);
	},

	/** Ask for an earlier version back. Moves nothing; a steward answers. */
	requestMove: async (event) => {
		const form = await event.request.formData();
		const outcome = await run('requestMove', () =>
			requestMove(
				event.locals.ctx!,
				{
					discussionId: event.params.id,
					targetProposalPostId: String(form.get('proposalPostId') ?? ''),
					reason: String(form.get('reason') ?? '')
				},
				{ db: getDb() }
			)
		);
		if ('status' in outcome) return outcome;
		const { postId } = outcome.result as { postId: string };
		redirect(303, backTo(event, form, postId));
	},

	/** A steward grants (the question moves) or declines (with a note). */
	answerMove: async (event) => {
		const form = await event.request.formData();
		const requestId = String(form.get('requestId') ?? '');
		const outcome = await run('answerMove', () =>
			answerMove(
				event.locals.ctx!,
				{
					requestId,
					grant: form.get('grant') === '1',
					note: String(form.get('note') ?? '') || null
				},
				{ db: getDb() }
			)
		);
		// Which request it was, so the refusal shows under that one.
		if ('status' in outcome) return fail(outcome.status, { ...outcome.data, requestId });
		const { postId, state } = outcome.result as { postId: string; state: string };
		// Granted, the question moved: land on the version now being asked about.
		if (state === 'granted') {
			const moved = currentProposal(getDiscussion(event.locals.ctx!, event.params.id), {
				db: getDb()
			});
			redirect(
				303,
				`/c/${event.params.slug}/discussions/${event.params.id}?v=${moved?.proposalVersion ?? ''}#post-${postId}`
			);
		}
		redirect(303, backTo(event, form, postId));
	},

	withdrawMove: async (event) => {
		const form = await event.request.formData();
		const requestId = String(form.get('requestId') ?? '');
		const outcome = await run('answerMove', () =>
			withdrawMove(event.locals.ctx!, { requestId }, { db: getDb() })
		);
		if ('status' in outcome) return fail(outcome.status, { ...outcome.data, requestId });
		return outcome;
	},

	/**
	 * One door onto a response.
	 *
	 * Objecting used to be its own action beside the round, which meant an
	 * objection could exist with no response behind it and a tally that did not
	 * know about it. A member now answers a proposal, and an objection is one of
	 * the three things that answer can be.
	 */
	respond: async (event) => {
		const form = await event.request.formData();
		return run('round', () =>
			getVotingProvider().respond(
				event.locals.ctx!,
				{
					proposalPostId: String(form.get('proposalPostId') ?? ''),
					value: String(form.get('value') ?? 'consent') as 'consent',
					reason: String(form.get('reason') ?? '') || undefined
				},
				{ db: getDb() }
			)
		);
	},

	freeze: async (event: RequestEvent) => {
		const form = await event.request.formData();
		// A blank field means "no tally". Anything else has to be a count: NaN
		// binds as NULL, so "twenty-one" was silently recorded as no tally at all,
		// on a decision that keeps its numbers forever.
		const bad: string[] = [];
		const number = (name: string) => {
			const raw = String(form.get(name) ?? '').trim();
			if (raw === '') return null;
			const parsed = Number(raw);
			if (!Number.isInteger(parsed) || parsed < 0) {
				bad.push(name);
				return null;
			}
			return parsed;
		};

		const counts = {
			tallyPresent: number('tallyPresent'),
			tallyFor: number('tallyFor'),
			tallyAgainst: number('tallyAgainst')
		};
		if (bad.length > 0) {
			return fail(400, { step: 'freeze', error: 'A tally is a whole number of people.' });
		}

		// A review date is a day on the community's calendar, so it starts at that
		// day's midnight in the community's zone — not UTC's, which put it on the
		// day before for everybody west of Greenwich. `openspec/changes/local-time`.
		const reviewRaw = String(form.get('reviewDueAt') ?? '').trim();
		const reviewDueAt = reviewRaw
			? localMidnight(reviewRaw, event.locals.ctx!.community.timezone)
			: null;
		if (reviewRaw && reviewDueAt === null) {
			return fail(400, { step: 'freeze', error: 'A review date has to be a date.' });
		}

		/**
		 * Who was present, and who agreed to be named for it.
		 *
		 * Asked at the freeze because nobody can go back and ask the room later
		 * (`docs/03` §10). The checkbox is per attendee: a community-level setting
		 * must never be able to publish somebody who did not consent.
		 */
		const attendees = form.getAll('attendee').map((value) => ({
			membershipId: String(value),
			consentedToPublish: form.getAll('attendeePublish').includes(String(value))
		}));

		// `new`, or the definition to overwrite. Absent when nothing was asked — and
		// the service refuses that if it should have been.
		const chosen = String(form.get('target') ?? '');
		const target: FreezeChoice | undefined =
			chosen === 'new'
				? { kind: 'new', title: String(form.get('definitionName') ?? '') }
				: chosen
					? { kind: 'version', definitionId: chosen }
					: undefined;

		const outcome = await run('freeze', () =>
			freeze(
				event.locals.ctx!,
				{
					discussionId: event.params.id,
					// The version the form was opened on, never "whatever is newest
					// now" — a steward who read v3 must not record v4's words.
					proposalPostId: String(form.get('proposalPostId') ?? '') || undefined,
					idempotencyKey: String(form.get('idempotencyKey') ?? ''),
					title: String(form.get('title') ?? ''),
					type: String(form.get('type') ?? 'operational') as 'operational',
					mechanism: String(form.get('mechanism') ?? ''),
					threshold: String(form.get('threshold') ?? '') || null,
					...counts,
					reviewDueAt,
					attendees,
					answers: form.getAll('answers').map(String),
					target,
					basis: String(form.get('basis') ?? ''),
					rationale: String(form.get('rationale') ?? '') || null
				},
				{ db: getDb() }
			)
		);

		if ('status' in outcome) return outcome;

		/**
		 * The mirror, after the freeze transaction has committed and never inside
		 * it (`docs/00` §9). A repository that is briefly behind is fine; a
		 * decision that failed to record because a git remote was unreachable is
		 * not.
		 */
		const recorded = outcome.result as { ref: string; title: string };
		enqueue(getDb(), systemClock, {
			kind: 'mirror-commit',
			payload: {
				communityId: event.locals.ctx!.community.id,
				actorLabel: membershipLabel(event.locals.ctx!.membership.seq),
				subject: `${recorded.ref} — ${recorded.title}`
			}
		});

		redirect(303, `/c/${event.params.slug}/d/${recorded.ref}`);
	}
};

/** This thread, on the version the form was sent from, at one post. */
function backTo(event: RequestEvent, form: FormData, postId: string): string {
	const version = Number(form.get('v') ?? '');
	return `/c/${event.params.slug}/discussions/${event.params.id}${version ? `?v=${version}` : ''}#post-${postId}`;
}
