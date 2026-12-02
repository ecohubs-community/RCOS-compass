<script lang="ts">
	import { useTime } from '#lib/time/use-time.ts';
	import { enhance } from '#lib/enhance.ts';
	import { afterNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	import { Dialog } from 'bits-ui';
	import Button, { buttonClass } from '#lib/components/ui/Button.svelte';
	import LinterPanel from '#lib/components/ui/LinterPanel.svelte';
	import LinterNotRun from '#lib/components/ui/LinterNotRun.svelte';
	import Markdown from '#lib/components/ui/Markdown.svelte';
	import MentionField from '#lib/components/discussions/MentionField.svelte';
	import ProposalCard from './_components/ProposalCard.svelte';
	import UnresolvedMentions from './_components/UnresolvedMentions.svelte';
	import { setThreadContext } from './_components/thread-context';
	import { ANSWER, ANSWERS, answerOf, type Answer } from './_components/answers';
	import ThreadEntry from './_components/ThreadEntry.svelte';
	import PassChecklist from './_components/PassChecklist.svelte';
	import { setMentionLabels } from '#lib/components/ui/mentions.ts';
	import TextField from '#lib/components/ui/TextField.svelte';
	import { links } from '#lib/links.ts';
	import RequirementRefs from '#lib/components/RequirementRefs.svelte';
	import QuestionGuide from '#lib/components/QuestionGuide.svelte';
	import * as m from '#lib/paraglide/messages.js';
	import { diffWords } from '#lib/shared/diff.ts';
	import IconArrowBackUp from '~icons/tabler/arrow-back-up';
	import IconFilePlus from '~icons/tabler/file-plus';
	import IconGavel from '~icons/tabler/gavel';
	import IconNotes from '~icons/tabler/notes';
	import IconSend from '~icons/tabler/send';
	import IconSnowflake from '~icons/tabler/snowflake';
	import IconX from '~icons/tabler/x';

	let { data, form } = $props();
	setThreadContext({
		get members() {
			return data.mentions.members;
		},
		get version() {
			return data.proposal?.version ?? null;
		},
		get editing() {
			return data.editing;
		}
	});
	setMentionLabels(() => data.mentions.labels);
	const slug = $derived(data.community.slug);
	/** The three types the register records, in the order RCOS gives them. */
	const DECISION_TYPES = [
		{ value: 'constitutional', label: m.freeze_type_constitutional },
		{ value: 'strategic', label: m.freeze_type_strategic },
		{ value: 'operational', label: m.freeze_type_operational }
	] as const;
	const errorFor = (step: string) => (form?.step === step ? form.error : undefined);

	/**
	 * The composer's three modes, carried in the URL.
	 *
	 * Replying never touches a version, and revising always produces a new one —
	 * the reply box is never the proposal editor, because revising is a
	 * deliberate act with a version number on it. In the URL rather than in a
	 * rune so that a member with no JavaScript can still reach the editor: with
	 * the mode in component state, the reply box was the only composer that
	 * rendered for them, and writing a rule became impossible.
	 */
	type Mode = 'reply' | 'revise' | 'meeting';
	const MODES: [Mode, string][] = [
		['reply', 'Reply'],
		['revise', 'Revise the proposal'],
		['meeting', 'Write up a meeting']
	];
	const mode = $derived(data.mode);
	/** The same screen, same version, different composer. */
	const modeHref = (next: Mode) => `?v=${data.proposal?.version ?? ''}&mode=${next}#composer`;

	/**
	 * The freeze opens in a sheet (docs/02 §7): a long form, readable at any
	 * width, with "Record decision" always on screen.
	 *
	 * It used to open at the end of the thread column and scroll itself into
	 * view — through an element reference that was never bound, so the scroll
	 * did nothing and the click looked dead.
	 *
	 * `?freeze=1` still opens it. Before the page has hydrated (or with no
	 * JavaScript at all) the same form renders in the page instead; once it has,
	 * only the sheet does — never both.
	 */
	let freezeOpen = $state(false);
	/**
	 * Opened when `?freeze=1` *arrives*, not whenever it is still there: every
	 * enhanced action re-runs the load with the same URL, and a sheet the steward
	 * closed must not reopen because they then consented in the panel.
	 */
	let freezeAsked = false;
	$effect(() => {
		const asked = data.freezeOpen;
		if (asked && !freezeAsked) freezeOpen = true;
		freezeAsked = asked;
	});
	let hydrated = $state(false);
	onMount(() => (hydrated = true));
	/** Where focus goes back to when the sheet closes. */
	let freezeOpener = $state<HTMLElement | null>(null);
	const canFreezeNow = $derived(
		!!data.proposal && data.can.freeze && data.proposal.state === 'open'
	);
	/** Pre-selected as present: whoever answered the version being frozen. */
	const answered = $derived(new Set(data.round?.responses.map((r) => r.membershipId) ?? []));

	/**
	 * The thread in order, with each proposal version drawn as one card.
	 *
	 * A version, the reasons given with answers to it and — when it came out of
	 * a room — the meeting that produced it are one thing to a reader, so they
	 * are one item here: the reasons and the meeting summary leave the main
	 * conversation and go into the card, which sits where the version was
	 * written. A reason whose version is unknown stays in the thread as it is.
	 */
	type Post = (typeof data.posts)[number];
	type Item =
		| { kind: 'post'; entry: Post }
		| {
				kind: 'proposal';
				proposal: Post;
				round: (typeof data.rounds)[number] | undefined;
				answers: Post[];
				meeting: Post | null;
		  };
	/**
	 * Replies, filed under the message or reason they answer rather than in the
	 * main conversation, where they would lose what they were answering.
	 */
	const replies = $derived(
		Map.groupBy(
			data.posts.filter((entry) => entry.replyToPostId !== null),
			(entry) => entry.replyToPostId!
		)
	);
	const repliesTo = (postId: string) => replies.get(postId) ?? [];
	/** "Reply" is a link, so it works before JavaScript: the post goes in the URL. */
	const replyHref = (postId: string) =>
		data.can.comment
			? `?${data.proposal ? `v=${data.proposal.version}&` : ''}reply=${postId}#composer`
			: null;

	/**
	 * Bring a linked post into view, opening whatever collapsed section it is in.
	 *
	 * A link to a reason (`#post-…`) or to a card's "Who & why" (`#why-v3`) lands
	 * inside a `<details>` that starts closed, and a browser will not scroll to
	 * something with no box. So the sections around the target open first. Runs
	 * after every navigation — including the one a reply ends with — and on a
	 * plain hash change.
	 */
	const reveal = () => {
		const id = decodeURIComponent(location.hash.slice(1));
		const target = id ? document.getElementById(id) : null;
		if (!target) return;
		if (target instanceof HTMLDetailsElement) target.open = true;
		for (let at = target.parentElement; at; at = at.parentElement) {
			if (at instanceof HTMLDetailsElement) at.open = true;
		}
		target.scrollIntoView({ block: 'start' });
	};
	afterNavigate(reveal);

	const thread = $derived.by((): Item[] => {
		const versions = new Set(
			data.posts.filter((entry) => entry.kind === 'proposal').map((entry) => entry.id)
		);
		const belongs = (entry: Post) =>
			(entry.kind === 'response' || entry.kind === 'offline_summary') &&
			entry.subjectPostId !== null &&
			versions.has(entry.subjectPostId);
		return data.posts
			.filter((entry) => !belongs(entry) && entry.replyToPostId === null)
			.map((entry): Item => {
				if (entry.kind !== 'proposal') return { kind: 'post', entry };
				const about = data.posts.filter(
					(other) => belongs(other) && other.subjectPostId === entry.id
				);
				return {
					kind: 'proposal',
					proposal: entry,
					round: data.rounds.find((round) => round.proposalPostId === entry.id),
					answers: about.filter((other) => other.kind === 'response'),
					meeting: about.find((other) => other.kind === 'offline_summary') ?? null
				};
			});
	});
	const clock = useTime();
	const time = (ms: number) => clock.moment(ms, 'dateTimeShort');
	const day = (ms: number) => clock.dateShort(ms);

	/** "2 days left", from the load's clock so the server and browser agree. */
	const left = (closesAt: number) => {
		const days = Math.floor((closesAt - data.now) / 86_400_000);
		return days >= 2
			? m.round_days_left_many({ count: days })
			: days === 1
				? m.round_days_left_one()
				: m.round_less_than_a_day();
	};
	/** The reader's own open request in this thread, if any — one at a time. */
	const myOpenRequest = $derived(
		data.moveRequests.find((request) => request.mine && request.state === 'open')
	);
	const resolvedObjections = $derived(
		data.proposal?.objections.filter((objection) => objection.state !== 'open') ?? []
	);

	/** The version on the rail's tally, drawn as one bar. */
	const railCount = (value: Answer) =>
		!data.round
			? 0
			: value === 'consent'
				? data.round.tally.consent
				: value === 'abstain'
					? data.round.tally.abstain
					: data.round.tally.objection;
</script>

<svelte:head><title>{data.thread.title} · {data.community.name}</title></svelte:head>

<!--
	eslint-disable svelte/no-navigation-without-resolve --
	Selecting a proposal version is this same page with a different `?v=`, so
	those hrefs are bare queries rather than `resolve` calls. The rule reads the
	attribute and cannot see that the link never leaves the route. Every href
	here that *does* navigate goes through `links`.
-->

{#snippet freezeForm(proposal: NonNullable<typeof data.proposal>)}
	<form
		method="POST"
		action="?/freeze"
		class="flex min-h-0 flex-1 flex-col"
		use:enhance
		aria-labelledby="freeze-heading"
	>
		<div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
			<p class="text-fg-muted text-meta">
				{data.requirement
					? `${data.requirement.title} · ${data.requirement.clauses
							.filter((clause) => clause.owned)
							.map((clause) => `§${clause.ref}`)
							.join(' ')}`.trim()
					: 'No clause'} · v{proposal.version} of {data.versions.length}, as written on {day(
					proposal.createdAt
				)}
			</p>

			{#if data.laterVersion}
				<p
					class="border-attention/40 bg-attention-subtle text-fg rounded-(--radius-control) border px-3 py-2"
				>
					This adopts v{proposal.version}. v{data.laterVersion} is the later version, and will stay freezable
					afterwards.
				</p>
			{/if}

			{#if data.round && data.round.status === 'open' && proposal.isCurrent}
				<!-- Repeated here so a steward freezes knowingly. It gates nothing (D8). -->
				<div class="border-border rounded-(--radius-control) border px-3 py-3">
					<PassChecklist
						checklist={data.round.checklist}
						rule={data.rule}
						{slug}
						headingId="freeze-to-pass"
					/>
				</div>
			{/if}

			{#if data.wouldBeProvisional}
				<p
					class="border-attention/40 bg-attention-subtle text-fg rounded-(--radius-control) border px-3 py-2"
				>
					Your Decision Matrix isn't adopted yet. This will be recorded as
					<strong>Provisional</strong> and listed for ratification later.
				</p>
			{/if}

			<input type="hidden" name="idempotencyKey" value={data.idempotencyKey} />
			<!-- The version the steward read, carried to the record. -->
			<input type="hidden" name="proposalPostId" value={proposal.id} />
			<TextField id="title" name="title" label="Title" value={data.thread.title} required />

			<fieldset class="flex flex-wrap gap-x-3">
				<legend class="text-fg mb-1 font-medium">{m.freeze_type_legend()}</legend>
				{#each DECISION_TYPES as type (type.value)}
					<label class="flex min-h-11 items-center gap-2">
						<input
							type="radio"
							name="type"
							value={type.value}
							checked={type.value === data.freezeType}
						/>
						<span>{type.label()}</span>
					</label>
				{/each}
				{#if data.freezeType === 'constitutional'}
					<p class="text-fg-muted text-meta w-full">{m.freeze_type_layer0_note()}</p>
				{/if}
			</fieldset>

			<div class="grid gap-3 sm:grid-cols-2">
				<TextField
					id="mechanism"
					name="mechanism"
					label="Mechanism"
					value={data.round ? data.round.tally.mechanism : ''}
					required
				/>
				<TextField id="threshold" name="threshold" label="Threshold" />
				<TextField
					id="tallyPresent"
					name="tallyPresent"
					label="Number present"
					inputmode="numeric"
					value={data.round ? String(data.round.tally.responded) : ''}
				/>
				<TextField
					id="tallyFor"
					name="tallyFor"
					label="In favour"
					inputmode="numeric"
					value={data.round ? String(data.round.tally.consent) : ''}
				/>
			</div>

			{#if data.members.length > 0}
				<!--
					Every current member, those who answered this version already ticked —
					the room is not always the round, and someone who was there without
					answering is still someone who was there. The service refuses anyone
					who is not a current member here. Consent to be named is per person: no
					community-level setting may publish somebody who did not agree
					(`docs/03` §10).
				-->
				<fieldset class="border-border rounded-(--radius-control) border p-3">
					<legend class="text-fg px-1 font-medium">Who was present</legend>
					<ul class="flex flex-col gap-1">
						{#each data.members as person (person.membershipId)}
							<li class="flex flex-wrap items-center gap-x-4">
								<label class="flex min-h-11 items-center gap-2">
									<input
										type="checkbox"
										name="attendee"
										value={person.membershipId}
										checked={answered.has(person.membershipId)}
									/>
									<span>{person.name}</span>
								</label>
								<label class="text-fg-secondary text-meta flex min-h-11 items-center gap-2">
									<input type="checkbox" name="attendeePublish" value={person.membershipId} />
									may be named outside the community
								</label>
							</li>
						{/each}
					</ul>
				</fieldset>
			{/if}

			<div class="grid gap-3 sm:grid-cols-2">
				<TextField
					id="reviewDueAt"
					name="reviewDueAt"
					label="Review date"
					type="date"
					hint={`Optional — when this should be looked at again. A day in ${data.communityTimeZone} time.`}
				/>
			</div>

			<label for="rationale" class="text-fg font-medium">
				Rationale — why this, and what it replaces
			</label>
			<textarea
				id="rationale"
				name="rationale"
				rows="3"
				class="border-border bg-raised text-fg rounded-(--radius-control) border p-2"></textarea>

			{#if errorFor('freeze')}<p role="alert" class="text-danger">{errorFor('freeze')}</p>{/if}
		</div>

		<!-- Always on screen while the form above it scrolls. -->
		<div class="border-border bg-surface flex flex-none items-center gap-3 border-t px-4 py-3">
			<Button type="submit" variant="primary" icon={IconGavel}>Record decision</Button>
			{#if hydrated}
				<button
					type="button"
					class="text-fg-secondary hover:text-fg min-h-11 cursor-pointer px-2 underline underline-offset-2"
					onclick={() => (freezeOpen = false)}>{m.freeze_cancel()}</button
				>
			{:else}
				<a
					href="?v={proposal.version}"
					class="text-fg-secondary hover:text-fg inline-flex min-h-11 items-center px-2 underline underline-offset-2"
					>{m.freeze_cancel()}</a
				>
			{/if}
		</div>
	</form>
{/snippet}

{#if hydrated && canFreezeNow && data.proposal}
	{@const proposal = data.proposal}
	<Dialog.Root bind:open={freezeOpen}>
		<Dialog.Portal>
			<Dialog.Overlay class="fixed inset-0 z-40 bg-black/50" />
			<Dialog.Content
				class="border-border bg-surface fixed inset-0 z-50 flex flex-col shadow-lg md:left-auto md:w-[560px] md:border-l"
				onCloseAutoFocus={(event) => {
					if (freezeOpener) {
						event.preventDefault();
						freezeOpener.focus();
					}
				}}
			>
				<div class="border-border flex flex-none items-center gap-2 border-b py-1 pr-1 pl-4">
					<Dialog.Title id="freeze-heading" class="text-fg min-w-0 flex-1 font-medium">
						Freeze v{proposal.version} into a decision
					</Dialog.Title>
					<Dialog.Close
						class="text-fg-secondary hover:text-fg hover:bg-raised inline-flex h-11 w-11 flex-none cursor-pointer items-center justify-center rounded-(--radius-control)"
						aria-label={m.freeze_close()}
					>
						<IconX class="h-4 w-4" aria-hidden="true" />
					</Dialog.Close>
				</div>
				{@render freezeForm(proposal)}
			</Dialog.Content>
		</Dialog.Portal>
	</Dialog.Root>
{/if}

<div class="flex min-h-0 flex-1 flex-col lg:overflow-clip">
	<!-- The thread's own header, above both panes. -->
	<header class="border-border flex-none border-b px-6 py-4">
		<p class="text-fg-muted text-meta">
			<a href={links.discussions(slug)} class="hover:text-fg underline underline-offset-2"
				>Discussions</a
			>
			{#if data.requirement}
				<span aria-hidden="true" class="px-1">·</span>{data.requirement.title}
			{/if}
		</p>
		<h1 class="text-page mt-1 font-medium">{data.thread.title}</h1>
		{#if data.requirement}
			<!-- The RCOS text this answers; each reference opens it in a sheet. -->
			<RequirementRefs
				requirement={data.requirement}
				hrefFor={(ref) => links.clause(slug, ref)}
				class="text-meta mt-1"
			/>
		{/if}
		{#if data.guide}
			<!--
				Closed by default: the conversation keeps the screen, and the guidance
				is one tap away. A <details>, so it opens with no JavaScript.
			-->
			<details class="mt-1 max-w-3xl">
				<summary class="text-fg-secondary hover:text-fg min-h-11 cursor-pointer py-2 font-medium"
					>{m.guide_heading()}</summary
				>
				<div class="max-h-[50dvh] overflow-y-auto pb-2">
					<QuestionGuide guide={data.guide} />
				</div>
			</details>
		{/if}
		{#if data.thread.decidedRef}
			<p class="text-fg-secondary text-meta mt-2">
				<!--
					What this thread has decided so far — not an instruction to go
					elsewhere. The same argument can come back, and a later version can be
					frozen in this thread months from now.
				-->
				Decided as
				<a
					href={links.decision(slug, data.thread.decidedRef)}
					class="hover:text-fg underline underline-offset-2"
					data-tabular>{data.thread.decidedRef}</a
				>. The discussion is still open.
			</p>
		{/if}
	</header>

	{#if !hydrated && data.freezeOpen && canFreezeNow && data.proposal}
		<!--
			The same form, in the page, for a browser that has not run (or will not
			run) the script that opens the sheet. Above both panes, so it is the
			first thing on screen rather than the last thing in the thread, and
			capped in height: on a wide screen the page clips its overflow, so an
			uncapped form would push "Record decision" out of reach.
		-->
		<section
			class="border-border bg-surface mx-6 my-4 flex max-h-[70dvh] flex-none flex-col rounded-(--radius-card) border"
			aria-labelledby="freeze-heading"
		>
			<h2 id="freeze-heading" class="text-section px-4 pt-4 font-medium">
				Freeze v{data.proposal.version} into a decision
			</h2>
			{@render freezeForm(data.proposal)}
		</section>
	{/if}

	<div class="flex min-h-0 flex-1 flex-col lg:flex-row lg:overflow-clip">
		<!-- ── The conversation ─────────────────────────────────────────── -->
		<div class="border-border flex min-h-0 flex-1 flex-col lg:min-w-0 lg:overflow-clip lg:border-r">
			<!--
				`tabindex` because the pane scrolls: a region with its own scrollbar
				and no focusable content is one a keyboard user cannot move through
				at all. axe's `scrollable-region-focusable`, and the reason the thread
				is reachable without a mouse.
			-->
			<!--
				Same as the rail below: the pane scrolls, so WCAG needs it focusable
				and Svelte's non-interactive rule has to give way.
			-->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				role="region"
				tabindex="0"
				aria-label="The discussion"
				class="min-h-0 flex-1 px-6 py-5 lg:overflow-y-auto"
			>
				<ol class="flex flex-col gap-5">
					{#each thread as item (item.kind === 'proposal' ? item.proposal.id : item.entry.id)}
						<li>
							{#if item.kind === 'post'}
								<ThreadEntry
									entry={item.entry}
									replies={repliesTo(item.entry.id)}
									replyHref={item.entry.kind === 'message' ? replyHref(item.entry.id) : null}
									moveRequest={data.moveRequests.find(
										(request) => request.postId === item.entry.id
									)}
									canAnswerMove={data.can.setCurrent}
								/>
							{:else}
								<!--
									A version and everything that answered it. A count in the panel
									can stand for one response or nineteen, so it cannot point at a
									single post; "Who & why" points here.
								-->
								<ProposalCard
									proposal={item.proposal}
									round={item.round}
									answers={item.answers}
									meeting={item.meeting}
									isCurrent={item.proposal.id === data.thread.currentProposalPostId}
									{repliesTo}
									{replyHref}
								/>
							{/if}
						</li>
					{/each}
				</ol>
			</div>

			<!-- ── The composer ──────────────────────────────────────────── -->
			{#if data.can.comment || data.can.propose}
				<!--
					At most half the screen, scrolling inside itself past that. The
					meeting form is two text areas and a button; on a short window it
					was taller than the pane, and the thread above it had nowhere left
					to be.
				-->
				<div
					id="composer"
					class="border-border bg-surface flex-none border-t px-6 py-4 lg:max-h-[50vh] lg:overflow-y-auto"
				>
					<div class="flex flex-wrap items-center gap-3">
						<!--
							Wraps rather than clips. `overflow-hidden` on a row of three
							labels is fine at 1440px and cuts the third one off at 375px,
							where the clipped half still answers a tap — so the control the
							person hit was not the control they saw.
						-->
						<div class="border-border flex flex-wrap rounded-(--radius-control) border">
							{#each MODES as [value, label] (value)}
								{#if value === 'reply' || data.can.propose}
									<a
										href={modeHref(value)}
										aria-current={mode === value ? 'true' : undefined}
										class="border-border border-r px-3 py-1.5 last:border-r-0 {mode === value
											? 'bg-raised text-fg'
											: 'text-fg-secondary hover:text-fg'}">{label}</a
									>
								{/if}
							{/each}
						</div>
						{#if mode === 'revise' && data.proposal}
							<p class="text-fg-muted text-meta">
								Revising opens v{data.proposal.version} in an editor and saves as v{(data.versions.at(
									-1
								)?.version ?? 0) + 1} — responses to v{data.proposal.version} stay with it.
							</p>
						{/if}
					</div>

					{#if mode === 'reply' && data.can.comment}
						<!--
							Emptied once the message is in. The action ends in a redirect to
							the new post, and the form's own reset only runs on a plain
							success — so the text sat in the box after it had been sent.
						-->
						<form
							method="POST"
							action="?/comment"
							class="mt-3 flex flex-col gap-2"
							use:enhance={() =>
								async ({ formElement, result, update }) => {
									if (result.type === 'redirect') formElement.reset();
									await update();
								}}
						>
							{#if data.proposal}<input type="hidden" name="v" value={data.proposal.version} />{/if}
							{#if data.replyingTo}
								<!--
									Who this answers, said before Send rather than discovered
									after. Cancel is a link back to the plain reply box.
								-->
								<input type="hidden" name="replyTo" value={data.replyingTo.id} />
								<p
									class="border-border bg-bg text-meta flex flex-wrap items-baseline gap-x-2 rounded-(--radius-control) border-l-2 px-3 py-2"
								>
									<span class="text-fg-secondary"
										>Replying to <span class="text-fg">{data.replyingTo.author}</span></span
									>
									<span class="text-fg-muted min-w-0 flex-1 truncate"
										>“{data.replyingTo.excerpt}”</span
									>
									<a
										href="?{data.proposal ? `v=${data.proposal.version}` : ''}#composer"
										class="text-fg-secondary hover:text-fg underline underline-offset-2">Cancel</a
									>
								</p>
							{/if}
							<label for="body" class="sr-only"
								>{data.replyingTo
									? `Reply to ${data.replyingTo.author}`
									: 'Reply to the thread'}</label
							>
							<MentionField
								id="body"
								name="body"
								rows={3}
								required
								placeholder={data.replyingTo
									? `Reply to ${data.replyingTo.author}…`
									: 'Reply to the thread…'}
								value={form?.suggestionKind === 'summary' ? (form?.suggestion ?? '') : ''}
								class="border-border bg-bg text-fg rounded-(--radius-control) border p-2"
								members={data.mentions.members}
							/>
							{#if errorFor('suggest')}<p role="alert" class="text-danger">
									{errorFor('suggest')}
								</p>{/if}
							<div class="flex flex-wrap items-center gap-3">
								<Button type="submit" icon={IconSend}>Send</Button>
								{#if data.assist}
									<!--
										A suggestion, in the box, with Send still to press. Nothing
										here posts anything — a member edits it and sends it under
										their own name.
									-->
									<!--
										`formnovalidate` because the box this button fills is
										`required`: without it the browser refuses the submit
										whenever the field is empty, which is exactly when somebody
										asks for a suggestion.
									-->
									<button
										type="submit"
										formaction="?/suggest"
										formnovalidate
										name="kind"
										value="summary"
										class="text-fg-secondary hover:text-fg text-meta cursor-pointer underline underline-offset-2"
										>✦ Summarise this thread</button
									>
								{/if}
							</div>
							{#if errorFor('comment')}<p role="alert" class="text-danger">
									{errorFor('comment')}
								</p>{/if}
						</form>
					{:else if mode === 'revise' && data.can.propose}
						<!--
							Prefilled with the selected version, because a revision starts
							from the text it revises. Submitting writes a new version and
							leaves the old one readable, with its own responses.
						-->
						<form method="POST" action="?/propose" class="mt-3 flex flex-col gap-2" use:enhance>
							<label for="proposal-body" class="text-fg font-medium">
								The text a decision would adopt
							</label>
							<MentionField
								id="proposal-body"
								name="body"
								rows={6}
								required
								value={form?.suggestionKind === 'draft'
									? (form?.suggestion ?? '')
									: (data.proposal?.raw ?? '')}
								class="border-border bg-bg text-fg rounded-(--radius-control) border p-2"
								members={data.mentions.members}
							/>
							{#if errorFor('suggest')}<p role="alert" class="text-danger">
									{errorFor('suggest')}
								</p>{/if}
							{#if data.amending}
								<p class="text-fg-secondary text-meta">
									{m.amend_line({ who: data.amending.raisedBy })}
								</p>
							{/if}
							<TextField
								id="revision-note"
								name="revisionNote"
								label="What changed"
								hint="Optional — a line in the thread saying what this revision did."
								value={data.amending
									? m.amend_revision_note({
											who: data.amending.raisedBy,
											reason: data.amending.reason
										})
									: ''}
							/>
							<div class="flex flex-wrap items-center gap-3">
								<Button type="submit" variant="secondary" icon={IconFilePlus}>
									Save as v{(data.versions.at(-1)?.version ?? 0) + 1}
								</Button>
								{#if data.assist}
									<!--
										`formnovalidate` because the box this button fills is
										`required`: without it the browser refuses the submit
										whenever the field is empty, which is exactly when somebody
										asks for a suggestion.
									-->
									<button
										type="submit"
										formaction="?/suggest"
										formnovalidate
										name="kind"
										value="draft"
										class="text-fg-secondary hover:text-fg text-meta cursor-pointer underline underline-offset-2"
										>✦ Draft one from the thread</button
									>
								{/if}
							</div>
							{#if errorFor('propose')}<p role="alert" class="text-danger">
									{errorFor('propose')}
								</p>{/if}
						</form>
					{:else if mode === 'meeting' && data.can.propose}
						<!--
							A first-class path, not a fallback: most real decisions in these
							communities are made in a room (UI spec §5.1).
						-->
						<form method="POST" action="?/offline" class="mt-3 flex flex-col gap-3" use:enhance>
							<label for="summary" class="text-fg font-medium">What happened</label>
							<textarea
								id="summary"
								name="summary"
								rows="3"
								required
								class="border-border bg-bg text-fg rounded-(--radius-control) border p-2"
							></textarea>
							<label for="offline-proposal" class="text-fg font-medium"
								>The proposal it produced <span class="text-fg-muted font-normal">— optional</span
								></label
							>
							<!--
								Not required: a meeting can talk a question through without
								reaching a text, and its write-up still belongs in the thread.
								Left empty, nothing goes on the table.
							-->
							<textarea
								id="offline-proposal"
								name="proposal"
								rows="3"
								aria-describedby="offline-proposal-hint"
								class="border-border bg-bg text-fg rounded-(--radius-control) border p-2"
							></textarea>
							<p id="offline-proposal-hint" class="text-fg-muted text-meta -mt-2">
								Leave it empty if the meeting reached no text — the summary is still recorded.
							</p>
							<Button type="submit" icon={IconNotes} class="self-start">Record the meeting</Button>
							{#if errorFor('offline')}<p role="alert" class="text-danger">
									{errorFor('offline')}
								</p>{/if}
						</form>
					{/if}
				</div>
			{/if}
		</div>

		<!-- ── On the table ─────────────────────────────────────────────── -->
		<aside
			class="border-border bg-surface flex min-h-0 w-full flex-none flex-col border-t lg:w-[430px] lg:overflow-clip lg:border-t-0"
			aria-labelledby="on-the-table"
		>
			<div class="border-border flex-none border-b px-4 py-3">
				<div class="flex flex-wrap items-center gap-2">
					<h2 id="on-the-table" class="text-fg-muted text-meta tracking-wide uppercase">
						On the table
					</h2>
					<span class="flex-1"></span>
					{#if data.versions.length > 0}
						<!--
							Navigation, not history: choosing a version changes the text, the
							responses, the linter and what the freeze would adopt. Links
							rather than buttons, so a version is shareable and the rail
							works with no JavaScript.
						-->
						<nav class="flex flex-wrap gap-1" aria-label="Proposal versions">
							{#each data.versions as version (version.id)}
								<a
									href="?v={version.version}"
									aria-current={version.version === data.proposal?.version ? 'true' : undefined}
									title={`${version.isCurrent ? 'The version being asked about' : 'Not the version being asked about'} — ${version.state === 'in_force' ? `frozen as ${version.ref}, in force` : version.state === 'superseded' ? `frozen as ${version.ref}, since superseded` : 'never frozen'}`}
									class="rounded-(--radius-control) border px-2 py-0.5 {version.version ===
									data.proposal?.version
										? 'border-border bg-raised text-fg'
										: 'border-transparent text-fg-secondary hover:text-fg'} {version.state ===
									'in_force'
										? 'border-accent'
										: version.state === 'superseded'
											? 'border-accent/40'
											: ''}"
								>
									v{version.version}
									<!--
										Three marks, not two. `◎` is the version being asked about,
										which used to be the newest by definition and is now a fact of
										its own — without it the rail would present a draft as the
										question while the response form sat elsewhere on the same screen.
									-->
									{#if version.isCurrent}<span class="text-info-fg" aria-hidden="true">◎</span>{/if}
									{#if version.state === 'in_force'}<span class="text-accent" aria-hidden="true"
											>●</span
										>{:else if version.state === 'superseded'}<span
											class="text-fg-muted"
											aria-hidden="true">◐</span
										>{/if}
								</a>
							{/each}
						</nav>
					{:else}
						<span class="text-fg-muted text-meta">nothing yet</span>
					{/if}
				</div>
				{#if data.proposal}
					<p class="text-fg-muted text-meta mt-2">
						v{data.proposal.version} · {data.proposal.author.label} · {day(data.proposal.createdAt)}
						{#if data.proposal.state === 'in_force'}
							· <span class="text-accent">recorded as {data.proposal.ref}</span>
						{:else if data.proposal.state === 'superseded'}
							· recorded as {data.proposal.ref}, since superseded
						{/if}
					</p>
				{/if}
			</div>

			<!--
				The rule below is silenced deliberately, and the two linters disagree.
				axe's `scrollable-region-focusable` requires a scrollable region to be
				reachable by keyboard, and this pane scrolls; Svelte objects to
				`tabindex` on anything non-interactive. A keyboard user who cannot
				scroll the rail cannot read it, so WCAG wins.
			-->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				role="region"
				tabindex="0"
				aria-label="The proposal on the table"
				class="flex min-h-0 flex-1 flex-col gap-4 px-4 py-4 lg:overflow-y-auto"
			>
				{#if !data.proposal}
					<!--
						The rail before anybody has proposed anything. A slot, not a second
						text area — the thread can run as long as it needs to.
					-->
					<div class="border-border rounded-(--radius-card) border border-dashed p-4">
						<p class="text-fg font-medium">No proposal on the table</p>
						<p class="text-fg-secondary mt-2">
							When somebody is ready to write the rule itself, it goes here — one text, versioned,
							and responses attach to the version they were given.
						</p>
						{#if data.can.propose}
							<div class="mt-3 flex flex-wrap items-center gap-3">
								<a
									href={modeHref('revise')}
									class="bg-accent-solid hover:bg-accent-solid-hover inline-flex items-center gap-1.5 rounded-(--radius-control) px-3 py-1.5 font-medium text-white"
									>Write a proposal</a
								>
								{#if data.assist}
									<form method="POST" action="?/suggest" use:enhance>
										<input type="hidden" name="kind" value="draft" />
										<button
											type="submit"
											class="text-fg-secondary hover:text-fg text-meta cursor-pointer underline underline-offset-2"
											>✦ Draft one from the thread</button
										>
									</form>
								{/if}
							</div>
						{/if}
					</div>
					<p class="text-fg-muted text-meta">
						The linter, the version list and the response tallies appear here as soon as there is a
						text to run them against.
					</p>
				{:else}
					{#if data.laterVersion}
						<p
							class="border-attention/40 bg-attention-subtle text-fg rounded-(--radius-control) border px-3 py-2"
						>
							You are looking at v{data.proposal.version}. v{data.laterVersion} is the later version.
						</p>
					{/if}

					{#if data.comparison}
						<!--
							What the revision did, word by word. A reader deciding whether to
							re-agree needs to see the change, not re-read the whole text and
							hope they spot it.
						-->
						<section class="border-border rounded-(--radius-card) border px-3 py-3">
							<div class="flex flex-wrap items-baseline gap-2">
								<h3 class="text-fg font-medium">
									v{data.comparison.fromVersion} → v{data.proposal.version}
								</h3>
								<span class="flex-1"></span>
								<a
									href="?v={data.proposal.version}"
									class="text-fg-secondary hover:text-fg underline underline-offset-2">Close</a
								>
							</div>
							<p class="mt-2 leading-relaxed">
								{#each diffWords(data.comparison.from, data.comparison.to) as part, i (i)}
									{#if part.kind === 'added'}
										<ins class="bg-accent-subtle text-fg no-underline">{part.text}</ins>
									{:else if part.kind === 'removed'}
										<del class="text-fg-muted">{part.text}</del>
									{:else}
										<span>{part.text}</span>
									{/if}
								{/each}
							</p>
						</section>
					{:else}
						<Markdown blocks={data.proposal.body} />
						<UnresolvedMentions names={data.proposal.unmentioned} />
					{/if}

					{#if data.previousVersion !== null && !data.comparison}
						<a
							href="?v={data.proposal.version}&compare=1"
							class="text-fg-secondary hover:text-fg self-start underline underline-offset-2"
							>Compare v{data.previousVersion} → v{data.proposal.version}</a
						>
					{/if}

					{#if data.can.setCurrent && !data.proposal.isCurrent}
						<!--
							Putting an earlier version back on the table.
							`openspec/changes/movable-current-proposal`.

							Only on a version that is not the question, only for somebody
							who may, and a plain form so it works before the bundle does.
							The sentence under the button says what it will do to the round
							that is running, because closing somebody's live round is not
							something a button labelled "put this back" announces on its own.
						-->
						<form
							method="POST"
							action="?/setCurrent"
							class="border-border rounded-(--radius-card) border px-3 py-3"
							use:enhance
						>
							<input type="hidden" name="proposalPostId" value={data.proposal.id} />
							<h3 class="text-fg font-medium">Put v{data.proposal.version} back on the table</h3>
							<p class="text-fg-muted text-meta mt-1">
								The community would be asked about v{data.proposal.version} again, with the responses
								it already has.
								{#if data.currentVersion !== null}
									Any round open on v{data.currentVersion} closes, and its responses stay with it.
								{/if}
								{#if data.round?.closesAt !== null && data.round?.closesAt !== undefined && data.round.closesAt <= data.now}
									<!--
										Said before the click, not discovered after. A deadline
										that has gone cannot be met, and leaving it on would have
										the round close itself again on the next page view.
									-->
									Its deadline has passed, so the round comes back without one.
								{/if}
							</p>
							<label for="move-reason" class="sr-only">Why</label>
							<input
								id="move-reason"
								name="reason"
								placeholder="Why — optional, and it goes in the thread…"
								class="border-border bg-bg text-fg mt-2 w-full rounded-(--radius-control) border px-2 py-1.5"
							/>
							<Button type="submit" variant="secondary" icon={IconArrowBackUp} class="mt-2">
								Put v{data.proposal.version} back on the table
							</Button>
							<!--
								A refusal is a sentence, not a button that does nothing: a
								round that ran out of time, or one everybody has answered,
								cannot come back, and the steward has to hear why.
							-->
							{#if errorFor('setCurrent')}<p role="alert" class="text-danger mt-2">
									{errorFor('setCurrent')}
								</p>{/if}
						</form>
					{/if}

					{#if data.can.requestMove && !data.proposal.isCurrent && data.thread.status !== 'abandoned'}
						<!--
							Asking for this version back. Anybody may ask; a steward answers,
							from the request in the thread (D10). Asking moves nothing.
						-->
						{#if myOpenRequest}
							<p
								class="border-border text-fg-secondary text-meta rounded-(--radius-card) border px-3 py-3"
							>
								{m.move_you_asked({ version: myOpenRequest.targetVersion ?? 0 })}
								<a
									href="?v={data.proposal.version}#post-{myOpenRequest.postId}"
									class="text-fg underline underline-offset-2">{m.move_see_request()}</a
								>
							</p>
						{:else}
							<form
								method="POST"
								action="?/requestMove"
								class="border-border rounded-(--radius-card) border px-3 py-3"
								use:enhance
							>
								<input type="hidden" name="proposalPostId" value={data.proposal.id} />
								<input type="hidden" name="v" value={data.proposal.version} />
								<h3 class="text-fg font-medium">
									{m.move_ask_heading({ version: data.proposal.version ?? 0 })}
								</h3>
								<p class="text-fg-muted text-meta mt-1">{m.move_ask_hint()}</p>
								<label for="ask-reason" class="text-fg mt-2 block">{m.move_ask_why()}</label>
								<textarea
									id="ask-reason"
									name="reason"
									rows="2"
									required
									class="border-border bg-bg text-fg mt-1 w-full rounded-(--radius-control) border p-2"
								></textarea>
								<Button type="submit" variant="secondary" icon={IconArrowBackUp} class="mt-2">
									{m.move_ask_submit({ version: data.proposal.version ?? 0 })}
								</Button>
								{#if errorFor('requestMove')}<p role="alert" class="text-danger mt-2">
										{errorFor('requestMove')}
									</p>{/if}
							</form>
						{/if}
					{/if}

					<!-- ── Responses to this version ──────────────────────── -->
					<section class="border-border rounded-(--radius-card) border" aria-labelledby="responses">
						<div class="border-border flex flex-wrap items-baseline gap-2 border-b px-3 py-2">
							<h3 id="responses" class="text-fg font-medium">
								Responses to v{data.proposal.version}
							</h3>
							<span class="flex-1"></span>
							{#if data.round}
								<span class="text-fg-secondary text-meta" data-tabular>
									{data.round.tally.responded} of {data.round.tally.eligible}
								</span>
							{:else}
								<span class="text-fg-muted text-meta">nobody yet</span>
							{/if}
						</div>

						{#if data.round?.status === 'open' && data.round.closesAt !== null}
							<!--
								A deadline, so it names its zone (the time-display spec), and the
								days left, so nobody has to do the arithmetic.
							-->
							<p class="text-fg-secondary text-meta px-3 pt-2" data-tabular>
								{m.round_closes({
									when: clock.deadline(data.round.closesAt),
									left: left(data.round.closesAt)
								})}
							</p>
						{/if}

						{#if data.round}
							<!--
								The tally in one bar and one line of words, and a single way to
								the names and reasons: the card for this version in the thread.
							-->
							<div class="flex flex-col gap-2 px-3 py-3">
								<span
									class="bg-border flex h-1.5 gap-px overflow-hidden rounded-full"
									aria-hidden="true"
								>
									{#each ANSWERS as value (value)}
										{#if railCount(value) > 0}
											<span class={ANSWER[value].bar} style="flex-grow: {railCount(value)}"></span>
										{/if}
									{/each}
									{#if data.round.tally.eligible - data.round.tally.responded > 0}
										<span
											style="flex-grow: {data.round.tally.eligible - data.round.tally.responded}"
										></span>
									{/if}
								</span>
								<p class="text-meta flex flex-wrap items-center gap-x-3" data-tabular>
									{#each ANSWERS as value (value)}
										<span class="text-fg-secondary flex items-center gap-1.5"
											><span class="h-1.5 w-1.5 rounded-full {ANSWER[value].dot}" aria-hidden="true"
											></span>{railCount(value)}
											{value === 'objection' ? 'object' : value}</span
										>
									{/each}
									<span class="flex-1"></span>
									<a
										href="#why-v{data.proposal.version}"
										onclick={() => requestAnimationFrame(reveal)}
										class="text-accent-fg hover:text-fg underline underline-offset-2"
										>Who &amp; why</a
									>
								</p>
							</div>
						{/if}

						{#if data.can.respond && data.proposal.isCurrent && data.proposal.state === 'open' && (!data.round || data.round.status === 'open')}
							<form
								method="POST"
								action="?/respond"
								class="border-border flex flex-col gap-2 border-t px-3 py-3"
								use:enhance
							>
								<input type="hidden" name="proposalPostId" value={data.proposal.id} />
								{#if data.round?.mine}
									{@const mine = data.round.mine}
									<!--
										What you already said, and that saying something else
										replaces it.

										A response is unique per member per round, so consenting
										and then objecting has always *replaced* the consent —
										but the screen never said so, and three buttons that
										stay live after you have pressed one read as three votes
										you can cast. Changing your mind is meant to be
										possible; looking like you voted twice is not.
									-->
									<p class="text-fg-secondary text-meta">
										You answered <span class="text-fg"
											>{answerOf(mine.value).label.toLowerCase()}</span
										>
										{time(mine.respondedAt)}. Answering again replaces it.
									</p>
								{/if}
								<label for="reason" class="sr-only">Add a reason</label>
								<input
									id="reason"
									name="reason"
									placeholder="Add a reason — optional on all three…"
									class="border-border bg-bg text-fg rounded-(--radius-control) border px-2 py-1.5"
								/>
								<p class="text-fg-muted text-meta">A reason posts into the thread.</p>
								<div class="flex gap-2">
									{#each ANSWERS as value (value)}
										{@const chosen = data.round?.mine?.value === value}
										<button
											type="submit"
											name="value"
											{value}
											aria-pressed={chosen ? 'true' : undefined}
											class="min-h-11 flex-1 cursor-pointer rounded-(--radius-control) border px-2 py-1.5 {chosen
												? ANSWER[value].chosen
												: 'border-border-strong text-fg hover:bg-raised'}"
										>
											{ANSWER[value].short}{#if chosen}<span class="sr-only">
													— your current answer</span
												>{/if}
										</button>
									{/each}
								</div>
								{#if errorFor('round')}<p role="alert" class="text-danger">
										{errorFor('round')}
									</p>{/if}
							</form>
						{:else if data.proposal.isCurrent && data.round && data.round.status !== 'open'}
							<!--
							The question is on this version and its round has reached its
							deadline. Offering the three buttons here put a member in front
							of a control that could only fail — and, until `respond` was
							taught that a version holds one round, quietly opened a second
							one whose answers no screen ever read.
						-->
							<p class="border-border text-fg-muted text-meta border-t px-3 py-2">
								The round on v{data.proposal.version} reached its deadline, so it takes no more responses.
								It can still be recorded.
							</p>
						{:else if !data.proposal.isCurrent}
							<!--
								"The text on the table" stopped being the same sentence as "the
								newest version" the moment a steward could put an earlier one back,
								so the line names the version actually being asked about.
							-->
							<p class="border-border text-fg-muted text-meta border-t px-3 py-2">
								v{data.currentVersion} is the version on the table, so this one takes no more responses.
							</p>
						{/if}

						{#if data.previousTally && data.previousTally.responded > 0}
							<p class="border-border text-fg-muted text-meta border-t px-3 py-2">
								v{data.previousTally.version} held {data.previousTally.consent}
								{data.previousTally.consent === 1 ? 'consent' : 'consents'} — not carried, the text changed.
							</p>
						{/if}

						{#if data.can.setClosing && data.proposal.isCurrent && data.proposal.state === 'open' && (!data.round || data.round.status === 'open')}
							<!--
								When the round closes: a steward's choice, said in the thread.
								Before anyone has answered, setting it opens the round (D7). A
								<details>, so it is one tap away and works with no JavaScript.
							-->
							<details class="border-border border-t px-3" open={errorFor('closing') !== undefined}>
								<summary
									class="text-fg-secondary hover:text-fg text-meta flex min-h-11 cursor-pointer items-center"
									>{data.round?.closesAt != null
										? m.round_change_closing()
										: m.round_set_closing()}</summary
								>
								<form
									method="POST"
									action="?/setClosing"
									class="flex flex-col gap-2 pb-3"
									use:enhance
								>
									<input type="hidden" name="proposalPostId" value={data.proposal.id} />
									<label for="closes-at" class="text-fg">{m.round_closes_at()}</label>
									<input
										id="closes-at"
										name="closesAt"
										type="datetime-local"
										required
										aria-describedby="closes-at-hint"
										class="border-border bg-bg text-fg min-h-11 rounded-(--radius-control) border px-2"
									/>
									<p id="closes-at-hint" class="text-fg-muted text-meta">
										{m.round_closing_hint({ zone: clock.zone() })}
										{#if !data.round}{m.round_closing_opens({
												version: data.proposal.version ?? 0
											})}{/if}
									</p>
									<Button type="submit" variant="secondary" class="self-start">
										{data.round ? m.round_save_closing() : m.round_open()}
									</Button>
									{#if errorFor('closing')}<p role="alert" class="text-danger">
											{errorFor('closing')}
										</p>{/if}
								</form>
							</details>
						{/if}
					</section>

					{#if data.round && data.round.status === 'open' && data.proposal.isCurrent}
						<PassChecklist
							checklist={data.round.checklist}
							rule={data.rule}
							{slug}
							headingId="to-pass"
						/>
					{/if}

					{#if data.proposal.objections.some((objection) => objection.state === 'open')}
						<!--
							Each open objection as the thing it is: a person, what they said,
							and what can be done about it — answer them, amend the text, resolve
							it with a note (for whoever may), or withdraw it (for the person who
							raised it). Tinted, because an open objection is the one thing on
							this panel nobody should miss. D9.
						-->
						<section class="flex flex-col gap-3" aria-labelledby="open-objections">
							<h3 id="open-objections" class="text-fg font-medium">Open objections</h3>
							{#each data.proposal.objections.filter((o) => o.state === 'open') as objection (objection.id)}
								{@const said = data.posts.find((entry) => entry.id === objection.postId)}
								{@const answered = objection.postId ? repliesTo(objection.postId).length : 0}
								<article
									class="border-danger/40 bg-danger/5 rounded-(--radius-card) border px-3 py-3"
								>
									<p class="flex flex-wrap items-center gap-x-2 gap-y-1">
										<span
											class="bg-danger-subtle text-fg text-meta flex h-6 w-6 flex-none items-center justify-center rounded-full font-medium"
											aria-hidden="true">{said?.author.initials ?? '!'}</span
										>
										<span class="text-fg font-medium"
											>{m.objection_objects({ who: objection.raisedBy })}</span
										>
										<span class="text-fg-muted text-meta">{day(objection.raisedAt)}</span>
										<span class="flex-1"></span>
										<span
											class="border-danger/40 text-fg-secondary text-meta rounded-(--radius-control) border px-1.5"
											>open · {answered} {answered === 1 ? 'reply' : 'replies'}</span
										>
									</p>
									<p class="text-fg mt-2">“{objection.reason}”</p>
									<div class="mt-3 flex flex-wrap items-center gap-2">
										{#if objection.postId && replyHref(objection.postId)}
											<a
												href={replyHref(objection.postId)}
												class="border-border-strong text-fg hover:bg-raised text-meta inline-flex min-h-11 items-center rounded-(--radius-control) border px-3"
												>Reply</a
											>
										{/if}
										{#if data.can.propose}
											<a
												href="?v={data.proposal.version}&mode=revise&amend={objection.id}#composer"
												class="border-border-strong text-fg hover:bg-raised text-meta inline-flex min-h-11 items-center rounded-(--radius-control) border px-3"
												>{m.objection_amend()}</a
											>
										{/if}
										{#if objection.mine}
											<form method="POST" action="?/resolveObjection" use:enhance>
												<input type="hidden" name="objectionId" value={objection.id} />
												<input type="hidden" name="state" value="withdrawn" />
												<button
													type="submit"
													class="text-fg-secondary hover:text-fg text-meta inline-flex min-h-11 cursor-pointer items-center px-2 underline underline-offset-2"
													>{m.objection_withdraw()}</button
												>
											</form>
										{/if}
									</div>
									{#if data.can.resolveObjection}
										<!--
											Addressed or overruled, always with a note: the register
											keeps it beside the objection forever, and "addressed" with
											nothing after it is one person's word against another's.
										-->
										<details class="mt-2">
											<summary
												class="text-fg-secondary hover:text-fg text-meta flex min-h-11 cursor-pointer items-center"
												>{m.objection_resolve()}</summary
											>
											<form
												method="POST"
												action="?/resolveObjection"
												class="flex flex-col gap-2"
												use:enhance
											>
												<input type="hidden" name="objectionId" value={objection.id} />
												<label for="note-{objection.id}" class="text-fg">{m.objection_note()}</label
												>
												<textarea
													id="note-{objection.id}"
													name="note"
													rows="2"
													required
													class="border-border bg-bg text-fg rounded-(--radius-control) border p-2"
												></textarea>
												<div class="flex flex-wrap gap-2">
													<button
														type="submit"
														name="state"
														value="addressed"
														class="border-border-strong text-fg hover:bg-raised text-meta inline-flex min-h-11 cursor-pointer items-center rounded-(--radius-control) border px-3"
														>{m.objection_mark_addressed()}</button
													>
													<button
														type="submit"
														name="state"
														value="overruled"
														class="border-border-strong text-fg hover:bg-raised text-meta inline-flex min-h-11 cursor-pointer items-center rounded-(--radius-control) border px-3"
														>{m.objection_overrule()}</button
													>
												</div>
											</form>
										</details>
									{/if}
								</article>
							{/each}
							{#if errorFor('object')}<p role="alert" class="text-danger">
									{errorFor('object')}
								</p>{/if}
						</section>
					{/if}

					{#if resolvedObjections.length > 0}
						<!-- Resolved, and still readable: who resolved it, how, and why. -->
						<section aria-labelledby="resolved-objections">
							<h3 id="resolved-objections" class="text-fg-secondary text-meta font-medium">
								{m.objection_resolved_heading()}
							</h3>
							<ul class="mt-2 flex flex-col gap-2">
								{#each resolvedObjections as objection (objection.id)}
									<li class="border-border text-meta border-l-2 pl-3">
										<p class="text-fg-secondary">
											{objection.raisedBy}: “{objection.reason}”
										</p>
										<p class="text-fg-muted mt-0.5">
											{objection.state === 'withdrawn'
												? m.objection_withdrawn()
												: objection.state === 'addressed'
													? m.objection_addressed_by({ who: objection.resolvedBy ?? '' })
													: m.objection_overruled_by({
															who: objection.resolvedBy ?? ''
														})}{#if objection.resolvedAt}&nbsp;· {day(objection.resolvedAt)}{/if}
										</p>
										{#if objection.resolutionNote}
											<p class="text-fg mt-0.5">{objection.resolutionNote}</p>
										{/if}
									</li>
								{/each}
							</ul>
						</section>
					{/if}

					{#if data.proposal.linter}
						<LinterPanel
							result={data.proposal.linter}
							heading="Linter on v{data.proposal.version}"
						/>
					{:else}
						<!--
							A version written before proposals were linted on write. There is
							nothing to re-run it from here — a new version gets its own result.
						-->
						<LinterNotRun canRun={false} />
					{/if}
				{/if}
			</div>

			<!-- ── The freeze ───────────────────────────────────────────── -->
			{#if data.proposal && data.can.freeze && data.proposal.state === 'open'}
				<div class="border-border flex-none border-t px-4 py-3">
					<!--
						A link to the server's own way of opening the form, so it works with
						no JavaScript; with it, the sheet opens in place.
					-->
					<a
						href="?v={data.proposal.version}&freeze=1"
						class={buttonClass('primary')}
						role="button"
						onclick={(event) => {
							event.preventDefault();
							freezeOpener = event.currentTarget;
							freezeOpen = true;
						}}
						onkeydown={(event) => {
							// A button answers Space as well as Enter; a link only Enter.
							if (event.key === ' ') {
								event.preventDefault();
								event.currentTarget.click();
							}
						}}
					>
						<IconSnowflake class="h-4 w-4 flex-none" aria-hidden="true" />
						Freeze v{data.proposal.version}
					</a>
					<p class="text-fg-muted text-meta mt-2">
						{#if data.round && data.round.tally.unresolvedObjections > 0}
							<!--
								Said before the form is submitted, not discovered after. The
								record keeps this number forever.
							-->
							Allowed with {data.round.tally.unresolvedObjections}
							{data.round.tally.unresolvedObjections === 1 ? 'objection' : 'objections'} open — the record
							will read "frozen with {data.round.tally.unresolvedObjections} unresolved
							{data.round.tally.unresolvedObjections === 1 ? 'objection' : 'objections'}".
						{:else}
							Recording is a human act with a name on it. A round informs it; it never performs it.
						{/if}
					</p>
				</div>
			{/if}
		</aside>
	</div>
</div>
