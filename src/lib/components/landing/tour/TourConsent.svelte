<script lang="ts">
	import { cn } from '#lib/components/ui/cn.js';
	import * as m from '#lib/paraglide/messages.js';
	import { demo } from '../demo.js';
	import { reveal } from '../reveal.js';
	import TourChip from './TourChip.svelte';

	/**
	 * Stage 3: the round's tally, then a steward freezes the version and it is a
	 * decision. Nothing adopts until somebody presses Freeze — the picture shows
	 * that order.
	 */
	let { level }: { level: number } = $props();

	const tally = $derived([
		{ label: m.landing_consent(), count: 14, tone: 'text-accent-fg' },
		{ label: m.landing_abstain(), count: 3, tone: 'text-attention-fg' },
		{ label: m.landing_object(), count: 0, tone: 'text-fg-muted' }
	]);
</script>

<div>
	<TourChip tone="info">{m.landing_tour_round_chip()}</TourChip>
	<p class="mt-2.25 text-xl font-semibold tracking-[-.01em]">{m.landing_q_leave_short()}</p>
</div>
<ul class="grid max-w-160 grid-cols-3 gap-3">
	{#each tally as row (row.label)}
		<li class="border-border bg-surface flex flex-col gap-1 rounded-[10px] border px-4 py-3.5">
			<span class={cn('text-[34px] leading-none font-semibold tabular-nums', row.tone)}
				>{row.count}</span
			>
			<span class="text-fg-secondary text-[12.5px]">{row.label}</span>
		</li>
	{/each}
</ul>
<div class="flex max-w-160 flex-wrap items-center gap-3.5">
	<span
		class={cn(
			'rounded-md border px-3.5 py-2 transition-all duration-300',
			level >= 1
				? 'bg-accent-solid border-accent-solid ring-accent-fg/30 text-white ring-4'
				: 'border-accent/40 bg-accent-subtle text-accent-fg ring-0'
		)}>{m.landing_tour_freeze_v3()}</span
	>
	<span class={cn('flex items-center gap-2.5', reveal(level >= 2))}>
		<span
			class="bg-accent-fg/15 text-accent-fg flex size-7 items-center justify-center rounded-full text-sm"
			>✓</span
		>
		<span>
			<span class="block text-sm font-semibold">{m.landing_tour_recorded()}</span>
			<span class="font-code text-fg-muted block text-[11.5px]">{demo.exitDecision}</span>
		</span>
	</span>
</div>
