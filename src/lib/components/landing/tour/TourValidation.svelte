<script lang="ts">
	import { cn } from '#lib/components/ui/cn.js';
	import * as m from '#lib/paraglide/messages.js';
	import { reveal } from '../reveal.js';
	import TourChip from './TourChip.svelte';

	/**
	 * Stage 3: the proposal is checked before anybody is asked to consent to it.
	 * The first three rows are the linter's own passing findings, word for word
	 * (`src/lib/server/linter/index.ts`); the last is the RCOS-Core 0.1 §3.6
	 * clauses the rule answers. They tick off one after another, then the
	 * proposal is ready for a round — nothing here adopts anything.
	 */
	let { level }: { level: number } = $props();

	const checks = $derived([
		m.landing_tour_check_subject(),
		m.landing_tour_check_process(),
		m.landing_tour_check_recorded()
	]);
	const clauses = ['3.6.1', '3.6.2', '3.6.5'];
	const STAGGER_MS = 300;
	const ticked = $derived(level >= 1);
	const delay = (i: number) => `${ticked ? i * STAGGER_MS : 0}ms`;
</script>

{#snippet tick(i: number)}
	<span
		class={cn(
			'relative flex size-5 flex-none items-center justify-center rounded-full border transition-colors duration-300',
			ticked ? 'border-accent-fg' : 'border-border-strong'
		)}
		style:transition-delay={delay(i)}
	>
		<span
			class={cn(
				'bg-accent-fg text-bg absolute -inset-px flex items-center justify-center rounded-full text-[11px] transition-opacity duration-300',
				ticked ? 'opacity-100' : 'opacity-0'
			)}
			style:transition-delay={delay(i)}>✓</span
		>
	</span>
{/snippet}

<div>
	<TourChip tone="info">{m.landing_tour_validation_chip()}</TourChip>
	<p class="mt-2.25 text-xl font-semibold tracking-[-.01em]">{m.landing_q_leave_short()}</p>
</div>
<p class="font-display text-fg max-w-160 text-[17px] leading-normal">
	{m.landing_rule_a()}
	{m.landing_rule_b()}
</p>
<ul class="border-border bg-surface flex max-w-160 flex-col gap-3 rounded-[10px] border p-4">
	{#each checks as check, i (i)}
		<li class="flex items-center gap-3 text-sm">
			{@render tick(i)}
			<span
				class={cn('transition-colors duration-300', ticked ? 'text-fg' : 'text-fg-muted')}
				style:transition-delay={delay(i)}>{check}</span
			>
		</li>
	{/each}
	<li class="flex flex-wrap items-center gap-3 text-sm">
		{@render tick(checks.length)}
		<span
			class={cn('transition-colors duration-300', ticked ? 'text-fg' : 'text-fg-muted')}
			style:transition-delay={delay(checks.length)}>{m.landing_tour_rcos_asks()}</span
		>
		<span class="flex gap-1.5">
			{#each clauses as ref (ref)}
				<span class="font-code border-border text-fg-secondary rounded border px-1.5 text-[11px]"
					>{ref}</span
				>
			{/each}
		</span>
	</li>
</ul>
<p
	class={cn(
		'border-accent/30 bg-accent/8 text-accent-fg flex max-w-160 items-center gap-2.5 rounded-[10px] border px-4 py-3 text-sm',
		reveal(level >= 2)
	)}
>
	<span>✓</span>{m.landing_tour_validation_ready()}
</p>
