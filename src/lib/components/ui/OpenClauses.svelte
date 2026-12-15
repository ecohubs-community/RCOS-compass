<script lang="ts">
	import ClauseRef from './ClauseRef.svelte';
	import { cn } from './cn.js';

	/**
	 * The required clauses a section still leaves open, after the words that say
	 * so: `Still open: §2.2.4, §2.2.5`. Named rather than counted, because a
	 * member who is told "one left" has to go and find out which.
	 */
	type Props = {
		label: string;
		refs: string[];
		hrefFor?: (ref: string) => string;
		class?: string;
	};
	let { label, refs, hrefFor, class: className = '' }: Props = $props();
</script>

{#if refs.length > 0}
	<span class={cn('inline-flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5', className)}>
		<span>{label}</span>
		{#each refs as ref (ref)}
			<ClauseRef {ref} href={hrefFor?.(ref)} />
		{/each}
	</span>
{/if}
