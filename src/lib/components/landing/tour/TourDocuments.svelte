<script lang="ts">
	import { cn } from '#lib/components/ui/cn.js';
	import * as m from '#lib/paraglide/messages.js';
	import { demo } from '../demo.js';
	import { reveal } from '../reveal.js';

	/**
	 * Stage 5: the rule, now one section of a governance document, and the ways
	 * out of the app that really exist — the PDF, the Markdown + JSON export, and
	 * a published read-only page.
	 */
	let { level }: { level: number } = $props();

	const exports = $derived([
		m.landing_export_pdf(),
		m.landing_export_markdown(),
		m.landing_export_public()
	]);
</script>

<article
	class="bg-site-card text-site-ink flex max-w-160 flex-col gap-2.5 overflow-hidden rounded-lg px-6 py-6 @2xl:px-8 @2xl:py-7"
>
	<p class="font-code text-site-muted text-[10.5px] tracking-[.04em] uppercase">
		{demo.community}
	</p>
	<p class="font-display text-[28px] leading-[1.1]">{m.landing_artifact_title()}</p>
	<p class="text-site-muted text-xs">{m.landing_artifact_meta_short()}</p>
	<div class="bg-site-line my-1.5 h-px"></div>
	<p class="text-[13px] font-semibold">{m.landing_artifact_s1_title()}</p>
	<p class="font-display text-site-ink-2 text-sm leading-normal">{m.landing_artifact_s1()}</p>
</article>
<div class={cn('flex max-w-160 flex-wrap items-center gap-2.5', reveal(level >= 1))}>
	{#each exports as label, i (label)}
		<span
			class={cn(
				'rounded-md border px-3 py-2 transition-shadow duration-300',
				i === 0 ? 'border-accent/40 bg-accent-subtle text-mint' : 'border-border text-fg-secondary',
				i === 0 && level >= 2 && 'ring-accent-fg/30 ring-4'
			)}>{label}</span
		>
	{/each}
</div>
