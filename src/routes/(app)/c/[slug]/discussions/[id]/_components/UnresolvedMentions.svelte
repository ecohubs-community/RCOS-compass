<script lang="ts">
	import * as m from '#lib/paraglide/messages.js';

	/**
	 * "@Ana mentioned nobody", under the author's own post.
	 *
	 * A name several members answer to is kept as text rather than guessed at,
	 * and nothing else says so — the writer would believe Ana had been told.
	 * Shown only to them, and only while the text still has it.
	 */
	let { names }: { names: { name: string; count: number }[] } = $props();
</script>

{#each names as unresolved (unresolved.name)}
	<p class="text-attention text-meta mt-1" role="note">
		{m.mention_unresolved({ name: unresolved.name, count: unresolved.count })}
	</p>
{/each}
