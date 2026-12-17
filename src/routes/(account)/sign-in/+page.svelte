<script lang="ts">
	import { enhance } from '#lib/enhance.ts';
	import Logo from '#lib/components/Logo.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import TextField from '#lib/components/ui/TextField.svelte';
	import * as m from '#lib/paraglide/messages.js';

	let { data, form } = $props();
	let pending = $state(false);
</script>

<svelte:head><title>{m.sign_in_title()} · RCOS Compass</title></svelte:head>

<a
	href="/"
	class="text-fg-muted hover:text-fg text-meta mb-6 inline-flex min-h-11 items-center gap-1"
>
	{m.sign_in_back_to_site()}
</a>

<Logo tone="paper" class="mx-auto mb-6 size-16" label="RCOS Compass" />

<main class="border-border bg-surface rounded-(--radius-card) border p-6">
	<h1 class="text-section font-medium">{m.sign_in_title()}</h1>

	{#if form && 'linkSent' in form}
		<p
			role="status"
			class="border-border bg-raised mt-6 rounded-(--radius-control) border px-3 py-2"
		>
			{m.sign_in_link_sent({ email: form.email })}
		</p>
	{:else if data.linkProblem && !form}
		<p
			class="border-attention/40 bg-attention-subtle text-fg mt-6 rounded-(--radius-control) border px-3 py-2"
		>
			{data.linkProblem === 'busy' ? m.sign_in_link_busy() : m.sign_in_link_failed()}
		</p>
	{/if}

	<form
		method="POST"
		action="?/password"
		class="mt-6 flex flex-col gap-4"
		use:enhance={() => {
			pending = true;
			return async ({ update }) => {
				await update();
				pending = false;
			};
		}}
	>
		<input type="hidden" name="redirectTo" value={data.redirectTo} />

		{#if form?.errors?.form}
			<p
				role="alert"
				class="border-danger/40 bg-danger-subtle text-danger rounded-(--radius-control) border px-3 py-2"
			>
				{form.errors.form}
			</p>
		{/if}

		<TextField
			id="email"
			name="email"
			label={m.sign_in_email_label()}
			type="email"
			autocomplete="username"
			required
			value={form?.email ?? ''}
			error={form?.errors?.email ?? ''}
		/>
		<TextField
			id="password"
			name="password"
			label={m.sign_in_password_label()}
			type="password"
			autocomplete="current-password"
			required
			error={form?.errors?.password ?? ''}
		/>
		<p class="text-fg-muted text-meta">{m.sign_in_link_hint()}</p>

		<Button type="submit" variant="primary" {pending} class="mt-2 w-full">
			{pending ? m.sign_in_pending() : m.sign_in_submit()}
		</Button>
		<Button type="submit" formaction="?/link" formnovalidate variant="secondary" class="w-full">
			{m.sign_in_link_submit()}
		</Button>
	</form>
</main>
