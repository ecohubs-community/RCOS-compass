<script lang="ts" module>
	/** One passage the card is about to map: whole, or the words of its excerpt. */
	export type HandPart = {
		passageId: string;
		/** Null for a document without pages. */
		page: number | null;
		number: number;
		excerpt: { start: number; end: number } | null;
		/** The stored words that will be claimed: the excerpt's, or the paragraph's. */
		text: string;
	};
</script>

<script lang="ts">
	import { enhance } from '#lib/enhance.ts';
	import Button from '#lib/components/ui/Button.svelte';
	import * as m from '#lib/paraglide/messages.js';
	import ClausePicker, { type ClauseOption } from './ClausePicker.svelte';

	/**
	 * Mapping paragraphs nobody has claimed yet, by hand. Offered when a member
	 * selects such a paragraph in the document, at every width.
	 *
	 * Words selected inside the paragraph (with JavaScript) become the excerpt;
	 * without a selection, or without JavaScript, the whole paragraph is mapped.
	 *
	 * With JavaScript the card can gather more passages into the same claim — the
	 * rest of a paragraph the page broke, from the next page
	 * (`multi-passage-evidence`, design decision 5). Gathering is buttons only:
	 * *Add a passage*, then a selection or a tap anywhere in the document, and
	 * *Remove* per part. Nothing to drag and nothing on hover, so it works at
	 * 375px and from the keyboard. Order is never asked for: the service keeps
	 * the document's.
	 */
	type Props = {
		/** Never empty. In the document's order. */
		parts: readonly HandPart[];
		clauses: readonly ClauseOption[];
		returnTo: string;
		error?: string | null;
		/** False until the page has JavaScript to keep parts across pages. */
		canGather?: boolean;
		/** The next selection or tap is added rather than starting over. */
		adding?: boolean;
		onadd?: () => void;
		oncanceladd?: () => void;
		onremove?: (passageId: string) => void;
		/** The claim was recorded. */
		onmapped?: () => void;
	};

	let {
		parts,
		clauses,
		returnTo,
		error = null,
		canGather = false,
		adding = false,
		onadd,
		oncanceladd,
		onremove,
		onmapped
	}: Props = $props();
	const action = $derived(`?${returnTo ? `${returnTo}&` : ''}/map`);
	const first = $derived(parts[0]!);
	const many = $derived(parts.length > 1);
	const where = (part: HandPart) =>
		part.page === null
			? m.workspace_hand_part({ number: part.number })
			: m.workspace_hand_part_paged({ page: part.page, number: part.number });
	const MAX = 12;
</script>

<section
	class="border-border-strong bg-surface rounded-(--radius-card) border border-dashed px-4 py-3.5"
	aria-labelledby="hand-{first.passageId}"
	data-hand-map
>
	<h2 id="hand-{first.passageId}" class="text-fg font-medium">
		{many
			? m.workspace_hand_heading_many({ count: parts.length })
			: m.workspace_hand_heading({ number: first.number })}
	</h2>
	{#if many}
		<p class="text-fg-muted text-meta mt-1">{m.workspace_hand_together()}</p>
		<ol class="mt-2 flex flex-col gap-2">
			{#each parts as part (part.passageId)}
				<li
					class="border-border flex items-start gap-2 border-t pt-2"
					data-hand-part={part.passageId}
				>
					<div class="min-w-0 flex-1">
						<p class="text-fg-secondary text-meta" data-tabular>
							{where(part)}{#if !part.excerpt}
								· {m.workspace_hand_part_whole()}{/if}
						</p>
						<p
							class="text-fg-secondary line-clamp-3 font-(family-name:--font-serif) text-[14px] leading-normal"
						>
							{part.text}
						</p>
					</div>
					{#if onremove}
						<Button
							type="button"
							size="sm"
							variant="ghost"
							class="min-h-11 flex-none"
							aria-label={m.workspace_hand_remove_label({ number: part.number })}
							onclick={() => onremove(part.passageId)}>{m.workspace_hand_remove()}</Button
						>
					{/if}
				</li>
			{/each}
		</ol>
	{:else}
		<p class="text-fg-muted text-meta mt-1">
			{first.excerpt ? m.workspace_hand_excerpt({ excerpt: first.text }) : m.workspace_hand_whole()}
		</p>
	{/if}

	{#if canGather}
		<div class="mt-3 flex flex-wrap items-center gap-2">
			{#if adding}
				<p role="status" class="text-fg-secondary text-meta min-w-0 flex-1">
					{m.workspace_hand_adding()}
				</p>
				<Button type="button" size="sm" class="min-h-11" onclick={() => oncanceladd?.()}
					>{m.workspace_hand_add_cancel()}</Button
				>
			{:else if parts.length < MAX}
				<Button type="button" size="sm" class="min-h-11" onclick={() => onadd?.()}
					>{m.workspace_hand_add()}</Button
				>
			{/if}
		</div>
	{/if}

	<form
		method="POST"
		{action}
		class="mt-3 flex flex-wrap items-end gap-2"
		use:enhance={() =>
			async ({ result, update }) => {
				await update();
				if (result.type === 'success') onmapped?.();
			}}
	>
		<!-- Each part's three fields at the same position; empty excerpt fields mean the whole paragraph. -->
		{#each parts as part (part.passageId)}
			<input type="hidden" name="passageId" value={part.passageId} />
			{#if many || part.excerpt}
				<input type="hidden" name="excerptStart" value={part.excerpt?.start ?? ''} />
				<input type="hidden" name="excerptEnd" value={part.excerpt?.end ?? ''} />
			{/if}
		{/each}
		<div class="min-w-56 flex-1">
			<ClausePicker id="hand-clause-{first.passageId}" options={clauses} />
		</div>
		<Button type="submit" variant="primary" class="mb-5">{m.workspace_hand_submit()}</Button>
	</form>
	{#if error}
		<p role="alert" class="text-danger text-meta">{error}</p>
	{/if}
</section>
