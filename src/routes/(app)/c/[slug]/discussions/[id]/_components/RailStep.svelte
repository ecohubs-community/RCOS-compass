<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * One step of the proposal panel: a number, a heading, what the step is for.
	 * `openspec/changes/discussion-panel-and-freeze-summary` D1–D2.
	 *
	 * Every step has the same shape, so a reader can tell where one ends and
	 * which are peers — the panel used to mix bordered cards, bare lists and a
	 * heading larger than all the others. The number follows the order a member
	 * goes through (read, respond, see what passing needs, check, record) and is
	 * counted from the steps that render, so it never skips.
	 *
	 * The number is decoration for sighted readers; the headings in document
	 * order carry the same sequence to a screen reader, and the heading text is
	 * left exactly as it was so links and searches still find it.
	 */
	interface Props {
		number: number;
		headingId: string;
		heading: string;
		/** One line: what this step is for. */
		purpose?: string;
		/** Beside the heading, right-aligned — a count, a link. */
		aside?: Snippet;
		children: Snippet;
		class?: string;
	}
	let {
		number,
		headingId,
		heading,
		purpose,
		aside,
		children,
		class: className = ''
	}: Props = $props();
</script>

<section aria-labelledby={headingId} data-step={number} class="flex flex-col gap-3 {className}">
	<div class="flex items-start gap-2.5">
		<span
			class="border-border-strong text-fg-secondary text-meta mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full border"
			aria-hidden="true"
			data-tabular>{number}</span
		>
		<div class="min-w-0 flex-1">
			<div class="flex flex-wrap items-baseline gap-x-2">
				<h3 id={headingId} class="text-fg font-medium">{heading}</h3>
				{#if aside}
					<span class="flex-1"></span>
					{@render aside()}
				{/if}
			</div>
			{#if purpose}<p class="text-fg-muted text-meta mt-0.5">{purpose}</p>{/if}
		</div>
	</div>
	{@render children()}
</section>
