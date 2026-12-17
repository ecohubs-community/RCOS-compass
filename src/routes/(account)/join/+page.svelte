<script lang="ts">
	import { resolve } from '$app/paths';
	import { enhance } from '#lib/enhance.ts';
	import Button from '#lib/components/ui/Button.svelte';
	import TextField from '#lib/components/ui/TextField.svelte';
	import * as m from '#lib/paraglide/messages.js';

	let { data, form } = $props();
</script>

<svelte:head>
	<title
		>{data.linkFailed ? m.join_link_failed_title() : m.join_requests_title()} · RCOS Compass</title
	>
</svelte:head>

<main class="border-border bg-surface rounded-(--radius-card) border p-6">
	{#if data.linkFailed && form && 'linkSent' in form}
		<!-- The same answer whatever is true of the address: see the server file. -->
		<h1 class="text-section font-medium">{m.join_check_heading()}</h1>
		<p role="status" class="text-fg-secondary mt-3">
			{m.sign_in_link_sent({ email: form.email ?? '' })}
		</p>
		<p class="text-fg-secondary mt-3">{m.join_link_failed_again()}</p>
	{:else if data.linkFailed}
		<h1 class="text-section font-medium">{m.join_link_failed_heading()}</h1>
		<p class="text-fg-secondary mt-3">{m.join_link_failed_body()}</p>
		<!-- `error` goes along so that, without JavaScript, the answer lands on
		     this page again rather than on sign-in. -->
		<form method="POST" action="?/link&error" class="mt-4 flex flex-col gap-4" use:enhance>
			<TextField
				id="email"
				name="email"
				label={m.join_email_label()}
				type="email"
				autocomplete="email"
				required
				value={form && 'email' in form ? form.email : ''}
				error={form?.errors?.email ?? ''}
			/>
			<Button type="submit" variant="primary" class="w-full">{m.join_link_failed_submit()}</Button>
		</form>
		<p class="text-fg-muted text-meta mt-4">
			{m.join_link_failed_have_password()}
			<a
				href="{resolve('/(account)/sign-in')}?redirectTo=%2Fjoin"
				class="text-accent-fg underline underline-offset-2"
			>
				{m.invitation_sign_in()}
			</a>
		</p>
	{:else if data.needsPassword}
		<h1 class="text-section font-medium">{m.join_password_heading()}</h1>
		<p class="text-fg-secondary mt-3">{m.join_password_body()}</p>
		<form method="POST" action="?/password" class="mt-4 flex flex-col gap-4" use:enhance>
			<TextField
				id="password"
				name="password"
				label={m.invitation_password_label()}
				hint={m.invitation_password_hint({ min: data.passwordMin })}
				type="password"
				autocomplete="new-password"
				required
				error={form?.errors?.password ?? ''}
			/>
			<Button type="submit" variant="primary" class="w-full">{m.join_password_submit()}</Button>
		</form>
	{:else}
		<h1 class="text-section font-medium">{m.join_waiting_heading()}</h1>
		<ul class="mt-3 flex flex-col gap-2">
			{#each data.waiting as request (request.communityName)}
				<li class="text-fg-secondary">
					{m.join_waiting_body({ community: request.communityName })}
				</li>
			{/each}
		</ul>
	{/if}
</main>
