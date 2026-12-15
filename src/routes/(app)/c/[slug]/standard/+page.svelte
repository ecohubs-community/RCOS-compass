<script lang="ts">
	import StatusChip from '#lib/components/ui/StatusChip.svelte';
	import * as m from '#lib/paraglide/messages.js';
	import { links } from '#lib/links.ts';
	import OpenClauses from '#lib/components/ui/OpenClauses.svelte';
	import LayerChecks from '#lib/components/LayerChecks.svelte';

	let { data } = $props();
	const slug = $derived(data.community.slug);
</script>

<svelte:head><title>Standard · {data.community.name}</title></svelte:head>

<main class="mx-auto w-full max-w-6xl px-6 py-8">
	<h1 class="text-page font-medium">The standard</h1>
	{#if data.counts}
		<p class="text-fg-secondary mt-2">
			{data.counts.clauses} clauses · {data.counts.mandatoryArtifacts} mandatory artifacts. You have
			answered {data.counts.satisfied} sections.
		</p>
	{/if}

	<!-- A GET form: a filtered view is a URL someone can send to another member. -->
	<form method="GET" class="mt-5">
		<label class="flex w-fit items-center gap-2">
			<input type="checkbox" name="gaps" value="1" checked={data.filters.gapsOnly} />
			<span>Show only what is still unanswered</span>
		</label>
		<noscript><button type="submit" class="mt-2 underline">Apply</button></noscript>
	</form>

	{#each data.layers as block (block.layer)}
		<LayerChecks {block} {slug} />
		{#each data.artifacts.filter((artifact) => artifact.layer === block.layer) as artifact (artifact.key)}
			{@render artifactSection(artifact)}
		{/each}
	{/each}
	{#each data.artifacts.filter((artifact) => !data.layers.some((block) => block.layer === artifact.layer)) as artifact (artifact.key)}
		{@render artifactSection(artifact)}
	{/each}
	{#if data.layers.length === 0 && data.artifacts.length === 0}
		<p class="text-fg-secondary mt-8">
			Nothing to show. This community has not adopted a standard yet.
		</p>
	{/if}
</main>

{#snippet artifactSection(artifact: (typeof data.artifacts)[number])}
		<section class="mt-8" aria-labelledby={artifact.key}>
			<div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
				<h2 id={artifact.key} class="text-section font-medium">{artifact.title}</h2>
				{#if artifact.layer !== null}
					<span class="text-fg-muted text-meta">Layer {artifact.layer}</span>
				{/if}
				{#if !artifact.mandatory}
					<span class="text-fg-muted text-meta">optional</span>
				{/if}
				<span class="text-fg-secondary text-meta ml-auto" data-tabular>
					{artifact.answered} of {artifact.authored} sections
				</span>
			</div>

			{#if artifact.filledByPlatform > 0}
				<p class="text-fg-muted text-meta mt-1">
					Its Ratification Record is written from the decision that adopted it — nothing for anyone
					to fill in.
				</p>
			{/if}

			<ul class="border-border mt-3 divide-y divide-(--color-border) rounded-(--radius-card) border">
				{#each artifact.sections as section (section.key)}
					{@const only = section.definitions[0]}
					<!--
						One unnamed definition answering the whole section is the section, so
						its title is the link. Anything else — a second one, or clauses left
						open — is listed underneath, each by its name.
					-->
					{@const whole =
						section.definitions.length === 1 &&
						section.partly === null &&
						only?.title === section.title}
					<li class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
						{#if whole && only}
							<a
								href={links.definition(slug, only.id)}
								class="text-fg min-w-0 flex-1 truncate underline underline-offset-2"
								>{section.title}</a
							>
						{:else}
							<span class="text-fg min-w-0 flex-1 truncate">{section.title}</span>
						{/if}
						{#if section.term}
							<!--
								A real link to the term's place in the glossary; the panel in the
								shell intercepts it when JavaScript is there. Terms get hit in the
								middle of a sentence, and making somebody leave the page to look
								one up is how they stop looking them up.
							-->
							<!--
								eslint-disable svelte/no-navigation-without-resolve --
								`links.glossary` is a `resolve` with the term's anchor appended;
								the rule reads the attribute, not the value's provenance.
							-->
							<a
								href="{links.glossary(slug)}#{section.term.key}"
								data-glossary-term={section.term.key}
								class="text-fg-secondary hover:text-fg text-meta underline underline-offset-2"
								>{section.term.label}</a
							>
							<!-- eslint-enable svelte/no-navigation-without-resolve -->
						{/if}
						<!-- One anchor per clause, so a card's "Open in Standard →" lands on its row. -->
						<span class="text-fg-muted text-meta" data-tabular>
							{#each section.refs as ref, index (ref)}{#if index > 0}
									·
								{/if}<span
									id="clause-{ref}"
									class="scroll-mt-20">{ref}</span
								>{:else}no clause{/each}
						</span>
						{#if section.partly}
							<span class="text-fg-secondary text-meta" data-tabular
								>{m.section_partly({
									answered: section.partly.answered,
									countable: section.partly.countable
								})}</span
							>
						{:else}
							<StatusChip status={section.status} />
						{/if}
						{#if section.optional}
							<span class="text-fg-muted text-meta">{m.section_optional()}</span>
						{/if}
						{#if section.rediscussed && whole}
							<span class="text-fg-muted text-meta">{m.definition_rediscussed()}</span>
						{/if}
						{#if whole && only?.provisional}
							<StatusChip modifier="provisional" />
						{/if}
						{#if section.partly}
							<OpenClauses
								label={m.section_still_open()}
								refs={section.partly.open}
								class="text-meta text-fg-secondary w-full"
							/>
						{/if}
						{#if !whole && section.definitions.length > 0}
							<ul class="border-border flex w-full flex-col gap-1 border-l-2 pl-3">
								{#each section.definitions as row (row.id)}
									<li class="flex flex-wrap items-center gap-x-3 gap-y-1">
										<a
											href={links.definition(slug, row.id)}
											class="text-fg inline-flex min-h-11 min-w-0 items-center underline underline-offset-2"
											>{row.title}</a
										>
										<span class="text-fg-muted text-meta" data-tabular
											>{row.refs.map((ref) => `§${ref}`).join(' · ')}</span
										>
										<StatusChip status={row.status} />
										{#if row.rediscussed}
											<span class="text-fg-muted text-meta">{m.definition_rediscussed()}</span>
										{/if}
										{#if row.provisional}<StatusChip modifier="provisional" />{/if}
									</li>
								{/each}
							</ul>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
{/snippet}
