<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { enhance } from '#lib/enhance.ts';
	import Button from '#lib/components/ui/Button.svelte';
	import HelpTip from '#lib/components/ui/HelpTip.svelte';
	import TextField from '#lib/components/ui/TextField.svelte';
	import { useTime } from '#lib/time/use-time.ts';
	import * as m from '#lib/paraglide/messages.js';
	import IconGavel from '~icons/tabler/gavel';
	import IconPencil from '~icons/tabler/pencil';
	import FreezeAnswers from './FreezeAnswers.svelte';
	import PassChecklist from './PassChecklist.svelte';
	import type { PageData } from '../$types';

	/**
	 * "Freeze vN into a decision": the form, in the sheet or in the page.
	 * `openspec/changes/discussion-panel-and-freeze-summary` D5.
	 *
	 * Most of it is already known: the title, the type, the mechanism and the
	 * tally from the round, who answered. Those are shown as text first, with
	 * Edit to change any of them, because a wall of pre-filled inputs reads as
	 * twelve things to do when there are usually two (the rationale and,
	 * perhaps, a review date).
	 *
	 * Every input is in the form whether or not it is showing. A hidden control
	 * is still submitted, so "Record decision" without Edit sends exactly the
	 * values the summary showed — nothing about what is recorded depends on
	 * which of the two the steward looked at.
	 */
	interface Props {
		data: PageData;
		proposal: NonNullable<PageData['proposal']>;
		/** The refusal from the last submit, if there was one. */
		error: string | undefined;
		/**
		 * False before the page has hydrated, and for good without JavaScript.
		 * Edit is a script, so then the fields show from the start.
		 */
		hydrated: boolean;
		onCancel: () => void;
	}
	let { data, proposal, error, hydrated, onCancel }: Props = $props();

	/** The three types the register records, in the order RCOS gives them. */
	const DECISION_TYPES = [
		{ value: 'constitutional', label: m.freeze_type_constitutional },
		{ value: 'strategic', label: m.freeze_type_strategic },
		{ value: 'operational', label: m.freeze_type_operational }
	] as const;

	const clock = useTime();
	const day = (ms: number) => clock.dateShort(ms);

	const title = $derived(data.thread.title);
	const mechanism = $derived(data.round ? data.round.tally.mechanism : '');
	const present = $derived(data.round ? String(data.round.tally.responded) : '');
	const inFavour = $derived(data.round ? String(data.round.tally.consent) : '');
	/** Pre-selected as present: whoever answered the version being frozen. */
	const answered = $derived(new Set(data.round?.responses.map((r) => r.membershipId) ?? []));
	const presentNames = $derived(
		data.members.filter((person) => answered.has(person.membershipId)).map((person) => person.name)
	);
	const typeLabel = $derived(
		DECISION_TYPES.find((type) => type.value === data.freezeType)?.label() ?? data.freezeType
	);

	/**
	 * Fields first when the summary would hide something that must be written
	 * (no round, so no mechanism) or fixed (the last submit was refused).
	 */
	const mustEdit = $derived(!title.trim() || !mechanism.trim() || error !== undefined);
	let pressedEdit = $state(false);
	const editing = $derived(!hydrated || mustEdit || pressedEdit);
	const fieldsId = $derived(`freeze-fields-v${proposal.version}`);

	/**
	 * Edit disappears with the summary it belongs to, so focus moves to the
	 * first field rather than falling back to the page behind the sheet.
	 */
	async function edit() {
		pressedEdit = true;
		await tick();
		document.getElementById('title')?.focus();
	}
</script>

{#snippet value(text: string)}
	{#if text.trim()}{text}{:else}<span class="text-fg-muted">{m.freeze_not_set()}</span>{/if}
{/snippet}

{#snippet term(label: string, help: string)}
	<dt class="text-fg-secondary flex items-center gap-1.5">{label}<HelpTip id={help} /></dt>
{/snippet}

<form
	method="POST"
	action="?/freeze"
	class="flex min-h-0 flex-1 flex-col"
	use:enhance={() =>
		async ({ result, update }) => {
			// A refusal can mean the section changed under the open form — somebody
			// else adopted a first definition. What it has to ask then is on the
			// server, so it is read again; what was typed stays. At the version the
			// form is for: the address may name none, and then a proposal made in the
			// meantime would take its place under the steward's hands. Before
			// `update`, because going anywhere clears the refusal. Only where the form
			// can still be sent: once this proposal is recorded (409), reading the
			// page again would close the form, and the reason with it.
			if (result.type === 'failure' && result.status === 400) {
				const here = new URL(page.url.href);
				here.searchParams.set('v', String(proposal.version));
				await goto(here, { replace: true, reset: false, refreshAll: true });
			}
			await update();
		}}
	aria-labelledby="freeze-heading"
>
	<div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
		<p class="text-fg-muted text-meta">
			{data.requirement?.title ?? 'No clause'} · v{proposal.version} of {data.versions.length}, as
			written on {day(proposal.createdAt)}
		</p>

		{#if data.laterVersion}
			<p
				class="border-attention/40 bg-attention-subtle text-fg rounded-(--radius-control) border px-3 py-2"
			>
				This adopts v{proposal.version}. v{data.laterVersion} is the later version, and will stay freezable
				afterwards.
			</p>
		{/if}

		{#if data.round && data.round.status === 'open' && proposal.isCurrent}
			<!-- Repeated here so a steward freezes knowingly. It gates nothing (D8). -->
			<div class="border-border rounded-(--radius-control) border px-3 py-3">
				<PassChecklist
					checklist={data.round.checklist}
					rule={data.rule}
					slug={data.community.slug}
					headingId="freeze-to-pass"
				/>
			</div>
		{/if}

		{#if data.wouldBeProvisional}
			<p
				class="border-attention/40 bg-attention-subtle text-fg rounded-(--radius-control) border px-3 py-2"
			>
				Your Decision Matrix isn't adopted yet. This will be recorded as
				<strong>Provisional</strong> and listed for ratification later.
			</p>
		{/if}

		<input type="hidden" name="idempotencyKey" value={data.idempotencyKey} />
		<!-- The version the steward read, carried to the record. -->
		<input type="hidden" name="proposalPostId" value={proposal.id} />

		{#if data.freezeOptions}
			<FreezeAnswers options={data.freezeOptions} {hydrated} />
		{/if}

		{#if !editing}
			<!--
				What the form will send, as text. A summary of the inputs below, not a
				second source: the values are the same expressions the inputs start
				from, and the inputs are what is submitted.
			-->
			<section
				class="border-border rounded-(--radius-control) border px-3 py-3"
				aria-labelledby="freeze-known"
			>
				<div class="flex flex-wrap items-start gap-x-3 gap-y-1">
					<p id="freeze-known" class="text-fg-muted text-meta min-w-0 flex-1">
						{m.freeze_summary_intro()}
					</p>
					<Button
						type="button"
						variant="secondary"
						icon={IconPencil}
						class="min-h-11"
						aria-expanded="false"
						aria-controls={fieldsId}
						onclick={edit}>{m.freeze_edit()}</Button
					>
				</div>
				<dl class="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[auto_1fr]">
					{@render term(m.freeze_title_label(), 'freeze_title')}
					<dd class="text-fg">{@render value(title)}</dd>
					{@render term(m.freeze_type_legend(), 'freeze_type')}
					<dd class="text-fg">{typeLabel}</dd>
					{@render term(m.freeze_mechanism(), 'freeze_mechanism')}
					<dd class="text-fg">{@render value(mechanism)}</dd>
					{@render term(m.freeze_threshold(), 'freeze_threshold')}
					<dd class="text-fg">{@render value('')}</dd>
					{@render term(m.freeze_present(), 'freeze_present')}
					<dd class="text-fg" data-tabular>{@render value(present)}</dd>
					{@render term(m.freeze_in_favour(), 'freeze_in_favour')}
					<dd class="text-fg" data-tabular>{@render value(inFavour)}</dd>
					{#if data.members.length > 0}
						{@render term(m.freeze_who_present(), 'freeze_attendees')}
						<dd class="text-fg">
							{#if presentNames.length > 0}
								<p data-tabular>
									{m.freeze_present_count({
										count: presentNames.length,
										total: data.members.length
									})}: {presentNames.join(', ')}
								</p>
							{:else}
								<p class="text-fg-muted">{m.freeze_present_nobody()}</p>
							{/if}
							<!-- Nobody is pre-consented, so until Edit this is always nobody. -->
							<p class="text-fg-muted text-meta mt-0.5">{m.freeze_named_nobody()}</p>
						</dd>
					{/if}
				</dl>
			</section>
		{/if}

		<div id={fieldsId} class="flex flex-col gap-3" hidden={!editing}>
			<TextField
				id="title"
				name="title"
				label={m.freeze_title_label()}
				help="freeze_title"
				value={title}
				required
			/>

			<fieldset class="flex flex-wrap gap-x-3" aria-labelledby="freeze-type-legend">
				<legend class="text-fg mb-1 flex items-center gap-1.5 font-medium">
					<span id="freeze-type-legend">{m.freeze_type_legend()}</span>
					<HelpTip id="freeze_type" />
				</legend>
				{#each DECISION_TYPES as type (type.value)}
					<label class="flex min-h-11 items-center gap-2">
						<input
							type="radio"
							name="type"
							value={type.value}
							checked={type.value === data.freezeType}
						/>
						<span>{type.label()}</span>
					</label>
				{/each}
				{#if data.freezeType === 'constitutional'}
					<p class="text-fg-muted text-meta w-full">{m.freeze_type_layer0_note()}</p>
				{/if}
			</fieldset>

			<div class="grid gap-3 sm:grid-cols-2">
				<TextField
					id="mechanism"
					name="mechanism"
					label={m.freeze_mechanism()}
					help="freeze_mechanism"
					value={mechanism}
					required
				/>
				<TextField
					id="threshold"
					name="threshold"
					label={m.freeze_threshold()}
					help="freeze_threshold"
				/>
				<TextField
					id="tallyPresent"
					name="tallyPresent"
					label={m.freeze_present()}
					help="freeze_present"
					inputmode="numeric"
					value={present}
				/>
				<TextField
					id="tallyFor"
					name="tallyFor"
					label={m.freeze_in_favour()}
					help="freeze_in_favour"
					inputmode="numeric"
					value={inFavour}
				/>
			</div>

			{#if data.members.length > 0}
				<!--
					Every current member, those who answered this version already ticked —
					the room is not always the round, and someone who was there without
					answering is still someone who was there. The service refuses anyone
					who is not a current member here. Consent to be named is per person: no
					community-level setting may publish somebody who did not agree
					(`docs/03` §10).
				-->
				<fieldset
					class="border-border rounded-(--radius-control) border p-3"
					aria-labelledby="freeze-present-legend"
				>
					<legend class="text-fg flex items-center gap-1.5 px-1 font-medium">
						<span id="freeze-present-legend">{m.freeze_who_present()}</span>
						<HelpTip id="freeze_attendees" />
					</legend>
					<ul class="flex flex-col gap-1">
						{#each data.members as person (person.membershipId)}
							<li class="flex flex-wrap items-center gap-x-4">
								<label class="flex min-h-11 items-center gap-2">
									<input
										type="checkbox"
										name="attendee"
										value={person.membershipId}
										checked={answered.has(person.membershipId)}
									/>
									<span>{person.name}</span>
								</label>
								<label class="text-fg-secondary text-meta flex min-h-11 items-center gap-2">
									<input type="checkbox" name="attendeePublish" value={person.membershipId} />
									{m.freeze_may_be_named()}
								</label>
							</li>
						{/each}
					</ul>
				</fieldset>
			{/if}
		</div>

		<!-- Nothing knows these in advance, so they are fields in both views. -->
		<div class="grid gap-3 sm:grid-cols-2">
			<TextField
				id="reviewDueAt"
				name="reviewDueAt"
				label={m.freeze_review_date()}
				help="freeze_review"
				type="date"
				hint={m.freeze_review_hint({ zone: data.communityTimeZone })}
			/>
		</div>

		<div class="flex items-center gap-1.5">
			<label for="rationale" class="text-fg font-medium">{m.freeze_rationale()}</label>
			<HelpTip id="freeze_rationale" />
		</div>
		<textarea
			id="rationale"
			name="rationale"
			rows="3"
			class="border-border bg-raised text-fg rounded-(--radius-control) border p-2"></textarea>

		{#if error}<p role="alert" class="text-danger">{error}</p>{/if}
	</div>

	<!-- Always on screen while the form above it scrolls. -->
	<div class="border-border bg-surface flex flex-none items-center gap-3 border-t px-4 py-3">
		<Button type="submit" variant="primary" icon={IconGavel}>{m.freeze_record()}</Button>
		{#if hydrated}
			<button
				type="button"
				class="text-fg-secondary hover:text-fg min-h-11 cursor-pointer px-2 underline underline-offset-2"
				onclick={onCancel}>{m.freeze_cancel()}</button
			>
		{:else}
			<a
				href="?v={proposal.version}"
				class="text-fg-secondary hover:text-fg inline-flex min-h-11 items-center px-2 underline underline-offset-2"
				>{m.freeze_cancel()}</a
			>
		{/if}
	</div>
</form>
