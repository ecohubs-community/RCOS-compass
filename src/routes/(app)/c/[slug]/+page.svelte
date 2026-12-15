<script lang="ts">
	import { useTime } from '#lib/time/use-time.ts';
	import { links } from '#lib/links.ts';
	import StatusChip from '#lib/components/ui/StatusChip.svelte';
	import HelpTip from '#lib/components/ui/HelpTip.svelte';
	import OpenClauses from '#lib/components/ui/OpenClauses.svelte';
	import CitedClauses from '#lib/components/ui/CitedClauses.svelte';
	import { buttonClass } from '#lib/components/ui/Button.svelte';
	import * as m from '#lib/paraglide/messages.js';

	let { data } = $props();

	const slug = $derived(data.community.slug);
	const time = useTime();
	const day = (ms: number) => time.date(ms);

	const EFFORT: Record<string, string> = {
		one_conversation: 'one conversation',
		one_meeting: 'one meeting',
		a_series: 'a series'
	};
</script>

<svelte:head><title>{data.community.name} · RCOS Compass</title></svelte:head>

<main class="mx-auto w-full max-w-6xl px-6 py-8">
	<h1 class="text-page font-medium">{data.community.name}</h1>

	{#if data.welcome}
		<section
			class="border-border bg-surface mt-6 rounded-(--radius-card) border p-4"
			aria-labelledby="welcome"
		>
			<h2 id="welcome" class="text-section font-medium">
				{m.dashboard_welcome_title({ community: data.community.name })}
			</h2>
			<p class="text-fg-secondary mt-2 max-w-prose">{m.dashboard_welcome_body()}</p>
			<p class="mt-3 flex flex-wrap gap-x-4 gap-y-2">
				<a
					href="#waiting"
					class="text-fg inline-flex min-h-11 items-center underline underline-offset-2"
					>{m.dashboard_welcome_waiting()}</a
				>
				<a
					href={links.path(slug)}
					class="text-fg inline-flex min-h-11 items-center underline underline-offset-2"
					>{m.dashboard_welcome_path()}</a
				>
			</p>
		</section>
	{/if}

	{#if data.start}
		{@const steps = [
			{
				done: data.start.described,
				label: m.dashboard_start_describe(),
				href: links.interview(slug)
			},
			{ done: data.start.invited, label: m.dashboard_start_invite(), href: links.members(slug) },
			{ done: data.start.discussed, label: m.dashboard_start_discuss(), href: '#next' }
		]}
		<section
			class="border-border bg-surface mt-6 rounded-(--radius-card) border p-4"
			aria-labelledby="start"
		>
			<h2 id="start" class="text-section font-medium">{m.dashboard_start_title()}</h2>
			<p class="text-fg-muted text-meta mt-1">{m.dashboard_start_intro()}</p>
			<ol class="mt-3 flex flex-col gap-1">
				{#each steps as step, index (index)}
					<li class="flex items-center gap-3">
						<span
							class={[
								'text-meta flex size-6 flex-none items-center justify-center rounded-full border',
								step.done
									? 'border-accent-solid bg-accent-solid text-white'
									: 'border-border text-fg-muted'
							]}
							aria-hidden="true">{step.done ? '✓' : index + 1}</span
						>
						<span class="sr-only"
							>{step.done ? m.dashboard_start_done() : m.dashboard_start_todo()}:</span
						>
						{#if step.done}
							<span class="text-fg-muted line-through">{step.label}</span>
						{:else}
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- links.* or an in-page anchor -->
							<a
								href={step.href}
								class="text-fg inline-flex min-h-11 items-center underline underline-offset-2"
								>{step.label}</a
							>
						{/if}
					</li>
				{/each}
			</ol>
		</section>
	{/if}

	<section class="mt-8" aria-labelledby="waiting">
		<h2 id="waiting" class="text-section font-medium">{m.dashboard_waiting_title()}</h2>
		{#if data.waiting.respond.length === 0 && data.waiting.record.length === 0 && data.waiting.joinRequests === 0}
			<p class="text-fg-secondary mt-3">{m.dashboard_waiting_none()}</p>
		{:else}
			<ul class="mt-3 flex flex-col gap-2">
				{#each data.waiting.respond as item (item.discussionId)}
					<li
						class="border-border flex flex-wrap items-center gap-x-4 gap-y-2 rounded-(--radius-control) border px-3 py-2"
					>
						<div class="min-w-0 flex-1">
							<p class="text-fg-muted text-meta">{m.dashboard_waiting_respond()}</p>
							<p class="text-fg font-medium">
								{item.title}
								<span class="text-fg-muted text-meta" data-tabular
									>· {m.dashboard_waiting_version({ version: item.version })}</span
								>
								{#if item.closesAt !== null}
									<span class="text-attention text-meta"
										>· {m.dashboard_waiting_closes({ when: time.deadline(item.closesAt) })}</span
									>
								{/if}
							</p>
						</div>
						<a
							href={links.discussion(slug, item.discussionId)}
							class={[buttonClass('primary'), 'min-h-11']}>{m.dashboard_waiting_respond_action()}</a
						>
					</li>
				{/each}
				{#each data.waiting.record as item (item.discussionId)}
					<li
						class="border-border flex flex-wrap items-center gap-x-4 gap-y-2 rounded-(--radius-control) border px-3 py-2"
					>
						<div class="min-w-0 flex-1">
							<p class="text-fg-muted text-meta">{m.dashboard_waiting_record()}</p>
							<p class="text-fg font-medium">
								{item.title}
								<span class="text-fg-muted text-meta" data-tabular
									>· {m.dashboard_waiting_version({ version: item.version })}</span
								>
							</p>
							<p class="text-fg-muted text-meta">{m.dashboard_waiting_record_hint()}</p>
						</div>
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- links.freeze is resolve() plus a query -->
						<a
							href={links.freeze(slug, item.discussionId)}
							class={[buttonClass('secondary'), 'min-h-11']}
							>{m.dashboard_waiting_record_action()}</a
						>
					</li>
				{/each}
				{#if data.waiting.joinRequests > 0}
					<li
						class="border-border flex flex-wrap items-center gap-x-4 gap-y-2 rounded-(--radius-control) border px-3 py-2"
					>
						<p class="text-fg min-w-0 flex-1">
							{data.waiting.joinRequests === 1
								? m.dashboard_waiting_join_one()
								: m.dashboard_waiting_join_many({ count: data.waiting.joinRequests })}
						</p>
						<a href={links.members(slug)} class={[buttonClass('secondary'), 'min-h-11']}
							>{m.dashboard_waiting_join_action()}</a
						>
					</li>
				{/if}
			</ul>
		{/if}
	</section>

	<!-- (b) in the mockup, first here: the questions are the point, the bars are context. -->
	<section class="mt-8" aria-labelledby="next">
		<div class="flex flex-wrap items-baseline justify-between gap-2">
			<h2 id="next" class="text-section font-medium">Your next 5</h2>
			{#if data.remaining > 5}
				<a
					href={links.standard(slug)}
					class="text-fg-secondary hover:text-fg underline underline-offset-2"
					>See all {data.remaining}</a
				>
			{/if}
		</div>
		<p class="text-fg-muted text-meta mt-1">{m.dashboard_next_subtitle()}</p>

		{#if data.next.length === 0}
			<p class="text-fg-secondary mt-3">
				Nothing is waiting. Every section the standard asks for has an adopted definition.
			</p>
		{:else}
			<ol
				class="border-border mt-3 divide-y divide-(--color-border) rounded-(--radius-card) border"
			>
				{#each data.next as item, index (item.sectionKey)}
					<li class="flex flex-wrap items-start gap-x-4 gap-y-2 p-4">
						<span
							class="text-fg-muted text-meta mt-0.5 w-4 flex-none"
							data-tabular
							aria-hidden="true">{index + 1}</span
						>
						<div class="min-w-0 flex-1">
							<h3 class="text-fg font-medium">{item.question}</h3>
							<p class="text-fg-muted text-meta mt-1">{item.reason}</p>
							<CitedClauses
								cites={item.cites}
								hrefFor={(ref) => links.clause(slug, ref)}
								class="text-meta mt-1"
							/>
							<OpenClauses
								label={m.section_still_open()}
								refs={item.stillOpen}
								hrefFor={(ref) => links.clause(slug, ref)}
								class="text-fg-secondary text-meta mt-1"
							/>
						</div>
						<div class="flex flex-none items-center gap-2">
							{#if item.layer !== null}
								<span class="text-fg-muted text-meta">Layer {item.layer}</span>
							{/if}
							<span
								class="border-border text-fg-secondary text-meta rounded-full border px-2 py-0.5"
								>{EFFORT[item.effort]}</span
							>
							<!--
								eslint-disable svelte/no-navigation-without-resolve --
								"Start discussion" starts one: it used to land on the standard
								browser, which has no form on it — the first step of the loop,
								pointed at a reference page. Every branch below is a `links.*`
								call, which is `resolve`; the rule reads the attribute rather
								than the value, so a `resolve` with a query string appended is
								not something it can see through.
							-->
							<a
								href={item.discussionId
									? links.discussion(slug, item.discussionId)
									: links.startDiscussion(slug, item.start, item.question)}
								class="border-border hover:border-border-strong text-fg rounded-(--radius-control) border px-2.5 py-1"
							>
								{item.discussionId ? 'Open discussion' : 'Start discussion'}
							</a>
							<!-- eslint-enable svelte/no-navigation-without-resolve -->
						</div>
					</li>
				{/each}
			</ol>
		{/if}
	</section>

	{#if data.language.have > 0}
		<p class="border-border text-fg-secondary mt-8 rounded-(--radius-card) border p-3">
			You already have language for <strong class="text-fg" data-tabular
				>{data.language.have} of {data.language.of}</strong
			>
			requirements, in documents you uploaded.
			<a href={links.documents(slug)} class="hover:text-fg underline underline-offset-2"
				>Review it</a
			>
			— turning it into a definition is what makes it count.
		</p>
	{/if}

	{#if data.readiness}
		<section class="mt-10" aria-labelledby="readiness">
			<div class="flex items-center gap-2">
				<h2 id="readiness" class="text-section font-medium">Readiness</h2>
				<HelpTip id="readiness" />
			</div>
			<!--
				The overall figure, repeated from the sidebar because the sidebar block
				is `lg:` only: below 1024px the product's headline number was on no
				screen at all, which the loop spec caught at 768 and 375.
			-->
			<div class="mt-3 flex items-center gap-3">
				<span class="text-fg-secondary w-44 flex-none">Overall</span>
				<span
					class="bg-border h-1.5 flex-1 overflow-hidden rounded-full"
					role="progressbar"
					aria-valuenow={data.readiness.percent}
					aria-valuemin="0"
					aria-valuemax="100"
					aria-label="Readiness"
				>
					<span class="bg-accent block h-full" style:width="{data.readiness.percent}%"></span>
				</span>
				<span class="text-fg text-meta w-24 flex-none text-right" data-tabular
					>{data.readiness.percent}%</span
				>
			</div>

			<ul class="mt-3 flex flex-col gap-2">
				{#each data.readiness.layers as layer (layer.layer)}
					<li class="flex items-center gap-3">
						<span class="text-fg-secondary w-44 flex-none truncate"
							>{layer.layer} · {layer.name}</span
						>
						<span
							class="bg-border h-1.5 flex-1 overflow-hidden rounded-full"
							role="progressbar"
							aria-valuenow={layer.percent ?? 0}
							aria-valuemin="0"
							aria-valuemax="100"
							aria-label={`Layer ${layer.layer}, ${layer.name}`}
						>
							<span class="bg-accent block h-full" style:width="{layer.percent ?? 0}%"></span>
						</span>
						<span class="text-fg-muted text-meta w-24 flex-none text-right" data-tabular>
							{#if layer.percent === null}
								nothing to answer
							{:else}
								{layer.percent}% · {layer.satisfied}/{layer.countable}
							{/if}
						</span>
					</li>
				{/each}
			</ul>
			<p class="text-fg-muted text-meta mt-3">
				{data.artifacts.complete} of {data.artifacts.total} artifacts complete.
			</p>
		</section>
	{/if}

	{#if data.attention.length > 0}
		<section class="mt-10" aria-labelledby="attention">
			<div class="flex items-baseline gap-2">
				<h2 id="attention" class="text-section font-medium">Needs attention</h2>
				<span class="text-attention bg-attention-subtle text-meta rounded-full px-1.5" data-tabular
					>{data.attention.length}</span
				>
			</div>
			<ul class="mt-3 flex flex-col gap-2">
				{#each data.attention as item (item.kind)}
					<li
						class="border-attention/40 bg-attention-subtle rounded-(--radius-control) border px-3 py-2"
					>
						{item.detail}
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<section class="mt-10" aria-labelledby="recent">
		<div class="flex flex-wrap items-baseline justify-between gap-2">
			<h2 id="recent" class="text-section font-medium">Recently decided</h2>
			<a
				href={links.decisions(slug)}
				class="text-fg-secondary hover:text-fg underline underline-offset-2">Decision register</a
			>
		</div>

		{#if data.recent.length === 0}
			<p class="text-fg-secondary mt-3">Nothing has been recorded yet.</p>
		{:else}
			<ul class="mt-3 flex flex-col gap-2">
				{#each data.recent as decision (decision.ref)}
					<li class="border-border/60 flex flex-wrap items-baseline gap-x-2 border-b pb-2">
						<a
							href={links.decision(slug, decision.ref)}
							class="text-fg font-medium underline underline-offset-2"
							data-tabular>{decision.ref}</a
						>
						<span class="text-fg">· {decision.title}</span>
						<span class="text-fg-secondary text-meta">
							· {decision.status === 'superseded' ? 'superseded, ' : ''}{day(decision.decidedAt)} by
							{decision.mechanism}{#if decision.tallyFor !== null && decision.tallyPresent !== null},
								{decision.tallyFor}
								of {decision.tallyPresent} present{/if}
						</span>
						{#if decision.provisional}
							<StatusChip modifier="provisional" />
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</main>
