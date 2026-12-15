<script lang="ts">
	import HelpTip from '#lib/components/ui/HelpTip.svelte';
	import ClauseRef from '#lib/components/ui/ClauseRef.svelte';
	import TextField from '#lib/components/ui/TextField.svelte';
	import * as m from '#lib/paraglide/messages.js';
	import type { PageData } from '../$types';

	/**
	 * What a frozen text becomes, and which clauses it answers.
	 * `openspec/changes/definitions-answer-clauses` D3, D4.
	 *
	 * Never behind Edit: everything else on this form is a detail of the record,
	 * and this decides which requirements the community is recorded as having
	 * answered. A new text starts with nothing ticked, so a claim is always one
	 * somebody made.
	 *
	 * Radios and checkboxes throughout, so it works before the page hydrates. The
	 * script only saves steps: it hides the name when there is nothing to name,
	 * and starts an overwritten definition from the clauses it answers now. Without
	 * it, the form says to tick those again.
	 */
	interface Props {
		options: NonNullable<PageData['freezeOptions']>;
		hydrated: boolean;
	}
	let { options, hydrated }: Props = $props();

	const NEW = 'new';
	let target = $state(NEW);
	const overwritten = $derived(
		options.ask ? options.existing.find((row) => row.definitionId === target) : undefined
	);
	const ticked = $derived(new Set(options.ask ? (overwritten?.answers ?? []) : options.answers));
	/** The version the ticks were taken from, so they are never there unexplained. */
	const continues = $derived(options.continues ?? (overwritten?.adopted ? overwritten.name : null));
	const refs = (list: string[]) => list.map((ref) => `§${ref}`).join(', ');
</script>

<input type="hidden" name="basis" value={options.basis} />

{#if options.ask}
	<fieldset
		class="border-border rounded-(--radius-control) border p-3"
		aria-labelledby="freeze-target-legend"
	>
		<legend class="text-fg flex items-center gap-1.5 px-1 font-medium">
			<span id="freeze-target-legend">{m.freeze_target_legend({ section: options.section })}</span>
			<HelpTip id="freeze_target" />
		</legend>
		<label class="flex min-h-11 items-center gap-2">
			<input type="radio" name="target" value={NEW} bind:group={target} />
			<span>
				{m.freeze_target_new()}
				<span class="text-fg-muted text-meta block">{m.freeze_target_new_note()}</span>
			</span>
		</label>
		{#each options.existing as row (row.definitionId)}
			<label class="flex min-h-11 items-center gap-2">
				<input type="radio" name="target" value={row.definitionId} bind:group={target} />
				<span>
					{row.adopted
						? m.freeze_target_overwrite({ name: row.name })
						: m.freeze_target_draft({ name: row.name })}
					{#if row.refs.length > 0}
						<span class="text-fg-muted text-meta block" data-tabular
							>{m.freeze_target_answers({ refs: refs(row.refs) })}</span
						>
					{/if}
				</span>
			</label>
		{/each}
		{#if !hydrated || target === NEW}
			<TextField
				id="definitionName"
				name="definitionName"
				label={m.freeze_target_name()}
				hint={m.freeze_target_name_hint()}
				required={hydrated}
				class="mt-2"
			/>
		{/if}
	</fieldset>
{/if}

{#if options.clauses.length > 0}
	<fieldset
		class="border-border rounded-(--radius-control) border p-3"
		aria-labelledby="freeze-answers-legend"
		aria-describedby="freeze-answers-intro"
	>
		<legend class="text-fg flex items-center gap-1.5 px-1 font-medium">
			<span id="freeze-answers-legend">{m.freeze_answers_legend()}</span>
			<HelpTip id="freeze_answers" />
		</legend>
		<p id="freeze-answers-intro" class="text-fg-secondary text-meta">
			{continues ? m.freeze_answers_continues({ name: continues }) : m.freeze_answers_intro()}
		</p>
		{#if options.ask && !hydrated}
			<!-- The ticks follow the choice above only with the script. -->
			<p class="text-attention text-meta mt-1">{m.freeze_answers_overwrite_plain()}</p>
		{/if}
		<!-- Keyed on the choice, so overwriting starts from what that text answers. -->
		{#key target}
			<ul class="mt-2 flex flex-col gap-1">
				{#each options.clauses as clause (clause.key)}
					{@const others = clause.answeredBy.filter((row) => row.definitionId !== target)}
					<li>
						<label class="flex min-h-11 items-start gap-2 py-2">
							<input
								type="checkbox"
								name="answers"
								value={clause.key}
								checked={ticked.has(clause.key)}
								class="mt-1 flex-none"
							/>
							<span class="min-w-0">
								<ClauseRef ref={clause.ref} class="text-fg font-medium" />
								<span class="text-fg-muted text-meta"
									>{clause.normativity === 'MUST'
										? m.freeze_answers_required()
										: m.freeze_answers_optional()}</span
								>
								<span class="text-fg-secondary block">{clause.body}</span>
								{#if others.length > 0}
									<span class="text-attention text-meta block"
										>{m.freeze_answers_taken({
											names: others.map((row) => row.name).join(', ')
										})}</span
									>
								{/if}
							</span>
						</label>
					</li>
				{/each}
			</ul>
		{/key}
	</fieldset>
{/if}
