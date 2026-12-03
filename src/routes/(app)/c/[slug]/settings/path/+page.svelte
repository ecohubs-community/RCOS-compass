<script lang="ts">
	import { useTime } from '#lib/time/use-time.ts';
	import { enhance } from '#lib/enhance.ts';
	import { links } from '#lib/links.ts';
	import * as m from '#lib/paraglide/messages.js';
	import HelpTip from '#lib/components/ui/HelpTip.svelte';
	import IconAlertTriangle from '~icons/tabler/alert-triangle';
	import IconCheck from '~icons/tabler/check';
	import IconChevronRight from '~icons/tabler/chevron-right';
	import IconDeviceFloppy from '~icons/tabler/device-floppy';
	import IconRestore from '~icons/tabler/restore';

	let { data, form } = $props();

	const slug = $derived(data.community.slug);
	const settings = $derived(data.settings);

	/**
	 * The three starting points, named once. The same vocabulary as the Path
	 * page's "What should we tackle first?", plus the one sentence that says what
	 * each one does — the part the bare button labels leave out.
	 */
	const PRESETS: Record<string, { label: () => string; desc: () => string }> = {
		unblock: { label: m.path_preset_unblock, desc: m.path_preset_unblock_desc },
		risky: { label: m.path_preset_risky, desc: m.path_preset_risky_desc },
		going: { label: m.path_preset_going, desc: m.path_preset_going_desc }
	};

	const LEVELS = ['off', 'low', 'normal', 'high'] as const;
	const LEVEL_LABEL: Record<(typeof LEVELS)[number], () => string> = {
		off: m.path_settings_level_off,
		low: m.path_settings_level_low,
		normal: m.path_settings_level_normal,
		high: m.path_settings_level_high
	};

	/** The two inputs a community can safely turn by level. */
	const TUNABLE = [
		{ id: 'risk', label: m.path_settings_risk_label, looks: m.path_settings_risk_looks },
		{
			id: 'attention',
			label: m.path_settings_attention_label,
			looks: m.path_settings_attention_looks
		}
	] as const;

	/** All four, for Advanced and the history table. */
	const FIELDS = [
		{
			id: 'dependency',
			label: m.path_settings_dependency_label,
			looks: m.path_settings_dependency_looks
		},
		{
			id: 'severity',
			label: m.path_settings_severity_label,
			looks: m.path_settings_severity_looks
		},
		{ id: 'risk', label: m.path_settings_risk_label, looks: m.path_settings_risk_looks },
		{
			id: 'attention',
			label: m.path_settings_attention_label,
			looks: m.path_settings_attention_looks
		}
	] as const;

	const time = useTime();
	const day = (ms: number) => time.date(ms);

	/** Keep the user's choice in the form after an enhanced submit. */
	const keep =
		() =>
		async ({ update }: { update: (o: { reset: boolean }) => Promise<void> }) =>
			update({ reset: false });

	/** Advanced opens itself when its numbers are what is wrong. */
	const advancedOpen = $derived(settings.structure !== null && !settings.structure.ok);
</script>

{#snippet influence(id: 'dependency' | 'severity' | 'risk' | 'attention')}
	{@const effect = settings.influence[id]}
	<!--
		Measured from this community's own list rather than asserted: a reason set
		high that nothing in their situation triggers is deciding nothing.
	-->
	<div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
		<div class="bg-border h-1 min-w-24 flex-1 overflow-hidden rounded-full">
			<div class="bg-accent h-full" style:width="{effect.share}%"></div>
		</div>
		<span class="text-fg-muted text-meta sm:whitespace-nowrap" data-tabular>
			{effect.affects === 0
				? m.path_settings_influence_none()
				: effect.share === 0
					? m.path_settings_influence_small({
							affects: effect.affects,
							questions: settings.questions
						})
					: m.path_settings_influence({
							share: effect.share,
							affects: effect.affects,
							questions: settings.questions
						})}
		</span>
	</div>
{/snippet}

<svelte:head
	><title>{m.path_settings_head_title({ community: data.community.name })}</title></svelte:head
>

<main class="mx-auto w-full max-w-6xl px-6 py-8">
	<h1 class="text-page flex items-center gap-2 font-medium">
		{m.path_settings_title()}
		<HelpTip id="path_order" />
	</h1>
	<p class="text-fg-secondary mt-2 max-w-prose">{m.path_settings_intro()}</p>
	<p class="text-fg-muted text-meta mt-2">
		{#if settings.isDefault}
			{m.path_settings_default_note()}
		{:else if settings.changedAt}
			{m.path_settings_changed_note({ date: day(settings.changedAt) })}
		{/if}
	</p>

	{#if form?.error}
		<p role="alert" class="text-attention mt-4">{form.error}</p>
	{:else if form?.saved}
		<p role="status" class="text-accent-fg mt-4">{m.path_settings_saved()}</p>
	{/if}

	{#if settings.structure && !settings.structure.ok}
		<p
			role="alert"
			class="border-attention/40 bg-attention-subtle text-fg mt-4 flex gap-2 rounded-(--radius-card) border p-3"
		>
			<IconAlertTriangle class="text-attention-fg mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
			<span>
				{m.path_settings_structure_warning({ minimum: settings.structure.minimumDependency })}
			</span>
		</p>
	{/if}

	<!-- 1. The question a community actually has. -->
	<section class="mt-8" aria-labelledby="tackle">
		<h2 id="tackle" class="text-section font-medium">{m.path_presets_heading()}</h2>
		<form
			method="POST"
			action="?/preset"
			use:enhance
			class="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3"
		>
			{#each data.presets as id (id)}
				{@const preset = PRESETS[id]}
				{@const inUse = settings.preset === id}
				<div
					class={[
						'bg-surface flex flex-col rounded-(--radius-card) border p-4',
						inUse ? 'border-accent' : 'border-border'
					]}
				>
					<p class="text-fg font-medium">{preset?.label() ?? id}</p>
					<p class="text-fg-secondary text-meta mt-1 flex-1">{preset?.desc()}</p>
					<div class="mt-3">
						{#if inUse}
							<span class="text-accent-fg inline-flex h-11 items-center gap-1.5 font-medium">
								<IconCheck class="h-4 w-4 flex-none" aria-hidden="true" />{m.path_settings_in_use()}
							</span>
						{:else if data.can.manage}
							<button
								type="submit"
								name="preset"
								value={id}
								aria-label="{m.path_settings_use()}: {preset?.label() ?? id}"
								class="border-border hover:border-border-strong text-fg inline-flex h-11 cursor-pointer items-center rounded-(--radius-control) border px-3"
								>{m.path_settings_use()}</button
							>
						{/if}
					</div>
				</div>
			{/each}
		</form>
		{#if settings.preset === null}
			<p class="text-fg-muted text-meta mt-2">{m.path_settings_own_mix()}</p>
		{/if}
	</section>

	<!-- 2. Named levels for the two reasons that are safe to turn. -->
	<section class="mt-10" aria-labelledby="tune">
		<h2 id="tune" class="text-section font-medium">{m.path_settings_tune_heading()}</h2>
		<p class="text-fg-muted text-meta mt-1">{m.path_settings_tune_help()}</p>

		<form method="POST" action="?/strengths" use:enhance={keep} class="mt-3 flex flex-col gap-4">
			{#each TUNABLE as input (input.id)}
				{@const current = settings.levels[input.id]}
				<fieldset class="border-border bg-surface min-w-0 rounded-(--radius-card) border p-4">
					<legend class="text-fg float-left w-full font-medium">{input.label()}</legend>
					<p class="text-fg-secondary clear-left pt-1">{input.looks()}</p>

					<div class="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
						{#each LEVELS as level (level)}
							<label
								class="border-border text-fg has-checked:border-accent has-checked:bg-accent-subtle has-focus-visible:outline-accent-fg inline-flex h-11 min-w-20 cursor-pointer items-center justify-center gap-1.5 rounded-(--radius-control) border px-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-disabled:cursor-default"
							>
								<input
									type="radio"
									name={input.id}
									value={level}
									checked={current === level}
									disabled={!data.can.manage}
									class="sr-only"
								/>
								{LEVEL_LABEL[level]()}
								<span class="text-fg-secondary text-meta" data-tabular
									>{data.levels[input.id][level]}</span
								>
							</label>
						{/each}
						{#if current === 'custom'}
							<!-- A number set in Advanced stays as it is unless a level is chosen. -->
							<label
								class="border-border text-fg has-checked:border-accent has-checked:bg-accent-subtle has-focus-visible:outline-accent-fg inline-flex h-11 cursor-pointer items-center rounded-(--radius-control) border px-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
							>
								<input
									type="radio"
									name={input.id}
									value="custom"
									checked
									disabled={!data.can.manage}
									class="sr-only"
								/>
								{m.path_settings_level_custom({ value: settings.weights[input.id] })}
							</label>
						{/if}
					</div>

					{@render influence(input.id)}

					{#if input.id === 'risk'}
						<p class="text-meta mt-2">
							<a href={links.interview(slug)} class="text-accent-fg underline underline-offset-2"
								>{m.path_settings_risk_link()}</a
							>
						</p>
					{/if}
				</fieldset>
			{/each}

			{#if data.can.manage}
				<div>
					<button
						type="submit"
						class="bg-accent-solid hover:bg-accent-solid-hover inline-flex h-11 cursor-pointer items-center gap-2 rounded-(--radius-control) px-4 font-medium text-white"
						><IconDeviceFloppy
							class="h-4 w-4 flex-none"
							aria-hidden="true"
						/>{m.path_settings_save()}</button
					>
				</div>
			{:else}
				<p class="text-fg-muted text-meta">{m.path_settings_steward_only()}</p>
			{/if}
		</form>
	</section>

	<!-- 3. The four numbers, which are the setting, for whoever wants them. -->
	<details class="group border-border mt-10 rounded-(--radius-card) border" open={advancedOpen}>
		<summary
			class="text-fg flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-2 font-medium [&::-webkit-details-marker]:hidden"
		>
			<IconChevronRight
				class="h-4 w-4 flex-none transition-transform group-open:rotate-90"
				aria-hidden="true"
			/>
			{m.path_settings_advanced()}
		</summary>

		<div class="border-border border-t p-4">
			<p class="text-fg-secondary flex max-w-prose items-start gap-2">
				<span>{m.path_settings_advanced_help()}</span>
				<HelpTip id="path_weight" class="mt-1" />
			</p>

			<!--
				`reset: false`: a successful `use:enhance` submit calls `form.reset()`,
				and Svelte carries these values as properties rather than attributes —
				so reset emptied every box, Svelte rewrote only the one whose value had
				changed, and the next save posted blanks for the rest. Found in a
				steward's own history: 250/10/10/8 became 50/12/0/0 across two saves.
			-->
			<form method="POST" action="?/save" use:enhance={keep} class="mt-4 flex flex-col gap-3">
				{#each FIELDS as field (field.id)}
					<div class="border-border bg-surface rounded-(--radius-card) border p-4">
						<div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
							<label for={field.id} class="text-fg min-w-0 grow basis-56 font-medium"
								>{field.label()}</label
							>
							<div class="flex flex-none items-center gap-2">
								<input
									id={field.id}
									name={field.id}
									type="number"
									min="0"
									step="1"
									required
									value={settings.weights[field.id]}
									disabled={!data.can.manage}
									class="border-border bg-raised text-fg h-11 w-24 rounded-(--radius-control) border px-3"
									data-tabular
								/>
								<span class="text-fg-muted text-meta whitespace-nowrap"
									>{m.path_settings_ships({ value: data.defaults[field.id] })}</span
								>
							</div>
						</div>
						<p class="text-fg-secondary text-meta mt-2">{field.looks()}</p>
						{@render influence(field.id)}
					</div>
				{/each}

				{#if data.can.manage}
					<div class="flex flex-wrap gap-2">
						<button
							type="submit"
							class="bg-accent-solid hover:bg-accent-solid-hover inline-flex h-11 cursor-pointer items-center gap-2 rounded-(--radius-control) px-4 font-medium text-white"
							><IconDeviceFloppy
								class="h-4 w-4 flex-none"
								aria-hidden="true"
							/>{m.path_settings_save_numbers()}</button
						>
						<button
							type="submit"
							formaction="?/reset"
							class="bg-raised border-border hover:border-border-strong inline-flex h-11 cursor-pointer items-center gap-2 rounded-(--radius-control) border px-4"
							><IconRestore
								class="h-4 w-4 flex-none"
								aria-hidden="true"
							/>{m.path_settings_reset()}</button
						>
					</div>
				{/if}
			</form>
		</div>
	</details>

	<section class="mt-10" aria-labelledby="preview">
		<h2 id="preview" class="text-section font-medium">{m.path_settings_preview_heading()}</h2>
		<p class="text-fg-muted text-meta mt-1">{m.path_settings_preview_help()}</p>
		<ol class="mt-3 flex flex-col gap-2">
			{#each settings.preview as item, index (item.sectionKey)}
				<li class="border-border bg-surface flex gap-3 rounded-(--radius-card) border p-3">
					<span class="text-fg-muted text-meta" data-tabular>{index + 1}</span>
					<span class="min-w-0">
						<span class="text-fg block">{item.question}</span>
						<span class="text-fg-muted text-meta block">{item.reason}</span>
					</span>
				</li>
			{/each}
		</ol>
	</section>

	{#if settings.history.length > 0}
		<section class="mt-10" aria-labelledby="history">
			<h2 id="history" class="text-section font-medium">{m.path_settings_history_heading()}</h2>
			<div class="mt-3 overflow-x-auto">
				<table class="w-full text-left">
					<thead class="text-fg-muted text-meta border-border border-b">
						<tr>
							<th class="py-2 pr-3 font-normal">{m.path_settings_history_changed()}</th>
							{#each FIELDS as field (field.id)}
								<th class="py-2 pr-3 font-normal">{field.label()}</th>
							{/each}
						</tr>
					</thead>
					<tbody>
						{#each settings.history as row (row.changedAt)}
							<tr class="border-border/60 border-b">
								<td class="py-2 pr-3 whitespace-nowrap" data-tabular>{day(row.changedAt)}</td>
								{#each FIELDS as field (field.id)}
									<td class="py-2 pr-3" data-tabular>{row[field.id]}</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{/if}
</main>
