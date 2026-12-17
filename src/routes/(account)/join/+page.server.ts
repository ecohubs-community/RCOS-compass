import { fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import * as v from 'valibot';
import { getAuth } from '#lib/server/auth/auth.ts';
import { hasPassword, setFirstPassword } from '#lib/server/auth/join-account.ts';
import { getDb } from '#lib/server/db/index.ts';
import { openRequestsOf } from '#lib/server/services/join-requests.ts';
import { landingFor } from '#lib/server/services/tenancy.ts';
import { emailSchema, fieldErrors } from '#lib/shared/schemas/auth.ts';
import { NEW_PASSWORD_MIN, joinPasswordSchema } from '#lib/shared/schemas/invitations.ts';
import type { Actions, PageServerLoad } from './$types';

/**
 * Where the verification mail of a join-link sign-up lands.
 * `openspec/changes/pilot-blockers` D4.
 *
 * Two jobs. First, an account made through a join link has no password — the
 * form did not ask for one, because whoever typed the address may not own it —
 * so the person the verification mail just signed in chooses it here. Then, the
 * person's own open requests: not the link's own page, because a steward may
 * replace the link while someone is confirming their address, and they must
 * still find out they are waiting rather than read "this link does not work".
 * Nothing of any community is shown here but its name.
 *
 * And a third, for a mailed link that signed nobody in. One that expired lands
 * here with an `error` in the query; a confirmation followed a second time lands
 * here with only the `from=mail` it was sent with (`AFTER_VERIFICATION` in
 * `[token]`). That person has no password to sign in with, so they are told what
 * happened and offered a new link. Only whether there is an `error` is read,
 * never what it says: the page is the same for every reason and every address,
 * and the code is not shown.
 */
export const load: PageServerLoad = ({ locals, url }) => {
	if (!locals.user) {
		const query = url.searchParams;
		if (query.has('error') || query.get('from') === 'mail') return { linkFailed: true as const };
		redirect(303, `${resolve('/(account)/sign-in')}?redirectTo=${encodeURIComponent('/join')}`);
	}
	const db = getDb();
	const needsPassword = !hasPassword(db, locals.user.id);
	const waiting = openRequestsOf(db, locals.user.id);
	if (!needsPassword && waiting.length === 0) redirect(303, landingFor(db, locals.user.id));
	return {
		linkFailed: false as const,
		needsPassword,
		waiting,
		passwordMin: NEW_PASSWORD_MIN
	};
};

export const actions: Actions = {
	/** The first password, by the signed-in owner of the address. Never a second. */
	password: async ({ request, locals }) => {
		if (!locals.user) {
			redirect(303, `${resolve('/(account)/sign-in')}?redirectTo=${encodeURIComponent('/join')}`);
		}
		const form = await request.formData();
		const parsed = v.safeParse(joinPasswordSchema, { password: form.get('password') });
		if (!parsed.success) return fail(400, { errors: fieldErrors(parsed.issues) });
		await setFirstPassword(getDb(), locals.user.id, parsed.output.password);
		return { passwordSet: true };
	},

	/**
	 * A new link, for somebody whose last one failed.
	 *
	 * A sign-in link whatever is true of the address, so there is nothing to tell
	 * apart from outside: it confirms an unproven address as well as the first
	 * mail would have, and to an address with no account it is refused when
	 * followed (`disableSignUp`), as on the sign-in page.
	 */
	link: async ({ request }) => {
		const form = await request.formData();
		const parsed = v.safeParse(emailSchema, form.get('email'));
		if (!parsed.success) {
			const errors: Record<string, string> = { email: parsed.issues[0].message };
			return fail(400, { email: String(form.get('email') ?? ''), errors });
		}
		const email = parsed.output;
		await getAuth()
			// From the root, not `resolve`: see `AFTER_VERIFICATION` in `[token]`.
			.api.signInMagicLink({ headers: request.headers, body: { email, callbackURL: '/join' } })
			// Any refusal reads the same from outside; the library has logged it.
			.catch(() => undefined);
		return { email, linkSent: true };
	}
};
