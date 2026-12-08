<script lang="ts">
	import { cn } from '#lib/components/ui/cn.js';
	import * as m from '#lib/paraglide/messages.js';

	/**
	 * Stage 1: the Path, cut to the one idea — the open questions in order, the
	 * top one picked out. `level` counts the beats of this stage; -1 before it,
	 * 9 after.
	 */
	let { level }: { level: number } = $props();

	const rows = $derived([
		m.landing_q_leave_short(),
		m.landing_q_who_decides_short(),
		m.landing_q_conflict_short()
	]);
</script>

<p class="text-xl font-semibold tracking-[-.01em]">{m.landing_tour_path_title()}</p>
<ol class="border-border bg-surface overflow-hidden rounded-lg border">
	{#each rows as q, i (i)}
		<li
			class={cn(
				'border-border flex flex-wrap items-center gap-x-3.5 gap-y-2.5 border-b px-4 py-4 transition-colors duration-500 last:border-b-0',
				i === 0 && level >= 1 && 'bg-raised',
				i > 0 && 'text-fg-secondary'
			)}
		>
			<span class="text-fg-muted w-4.5 text-xs">{i + 1}</span>
			<span class="flex min-w-40 flex-1 flex-col gap-1">
				<span class="text-base">{q}</span>
				{#if i === 0}
					<span
						class={cn(
							'text-accent-fg text-xs transition-opacity duration-500',
							level >= 1 ? 'opacity-100' : 'opacity-0'
						)}>{m.landing_tour_path_unblocks()}</span
					>
				{/if}
			</span>
			{#if i === 0}
				<span
					class={cn(
						'ml-8 rounded-md border px-3 py-1.75 text-xs transition-all duration-300 @xl:ml-0',
						level >= 2
							? 'bg-accent-solid border-accent-solid ring-accent-fg/30 text-white ring-4'
							: 'border-accent/40 bg-accent-subtle text-accent-fg ring-0'
					)}>{m.landing_tour_start_discussion()}</span
				>
			{/if}
		</li>
	{/each}
</ol>
