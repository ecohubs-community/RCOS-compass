import { fail, redirect } from '@sveltejs/kit';
import * as v from 'valibot';
import { getAuth } from '#lib/server/auth/auth.ts';
import { readAuth } from '#lib/server/auth/api.ts';
import { applyAuthCookies } from '#lib/server/auth/cookies.ts';
import { stampAbsoluteExpiry } from '#lib/server/auth/session.ts';
import { systemClock } from '#lib/server/clock.ts';
import { getDb } from '#lib/server/db/index.ts';
import { askedTarget } from '#lib/server/http/redirect-target.ts';
import { recordAudit } from '#lib/server/services/audit.ts';
import { landingFor } from '#lib/server/services/tenancy.ts';
import { readAddress } from '#lib/server/http/client-address.ts';
import { emailSchema, fieldErrors, signInSchema } from '#lib/shared/schemas/auth.ts';
import * as m from '#lib/paraglide/messages.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * Sign-in. docs/04-security.md §3.
 *
 * One message for every failure. A wrong password, an address with no account
 * and an unverified address all answer the same way, because any difference
 * between them is a list of who has an account here — and this instance's users
 * are members of named communities.
 *
 * In the browser's language (`signInLocale`): there is no community yet to ask.
 *
 * Without a destination asked for, the person lands where they work
 * (`landingFor`). The form carries the asked-for destination, or nothing, so the
 * difference survives the round trip.
 *
 * A sign-in link that expired or was used comes back here with an `error` in the
 * query (`afterFailedLink`). Only whether there is one is read, never what it
 * says: an address with no account fails the same way, and reads the same. A link
 * refused before it was tried arrives with `busy` (`refuseLink` in
 * `rate-limit-request.ts`), and still works.
 */
export const load: PageServerLoad = ({ locals, url }) => {
	const asked = askedTarget(url.searchParams.get('redirectTo'));
	if (locals.user) redirect(303, asked ?? landingFor(getDb(), locals.user.id));
	const linkProblem: 'failed' | 'busy' | null = url.searchParams.has('busy')
		? 'busy'
		: url.searchParams.has('error')
			? 'failed'
			: null;
	return { redirectTo: asked ?? '', linkProblem };
};

/**
 * Where a sign-in link leads when it does not work: back here, where a new one
 * can be asked for, still knowing where the person was going. Without it the
 * library takes them to the destination itself, which is signed out and has
 * nothing to say about the link.
 */
function afterFailedLink(asked: string | null): string {
	return asked ? `/sign-in?${new URLSearchParams({ redirectTo: asked })}` : '/sign-in';
}

export const actions: Actions = {
	/**
	 * A sign-in link instead of a password — the only way in for an account that
	 * has none (`pnpm admin:create`, a member who never set one).
	 *
	 * The same answer whether or not the address has an account. The library
	 * mails an unknown address too, and refuses when the link is followed
	 * (`disableSignUp`), so neither the page nor the inbox tells a stranger who
	 * has an account here.
	 */
	link: async ({ request }) => {
		const form = await request.formData();
		const asked = askedTarget(String(form.get('redirectTo') ?? '') || null);
		const parsed = v.safeParse(emailSchema, form.get('email'));
		if (!parsed.success) {
			const errors: Record<string, string> = { email: parsed.issues[0].message };
			return fail(400, { email: String(form.get('email') ?? ''), errors });
		}
		const email = parsed.output;
		await getAuth()
			.api.signInMagicLink({
				headers: request.headers,
				body: {
					email,
					callbackURL: asked ?? '/',
					errorCallbackURL: afterFailedLink(asked)
				}
			})
			// Any refusal reads the same from outside; the library has logged it.
			.catch(() => undefined);
		return { email, linkSent: true };
	},

	password: async ({ request, cookies, url, getClientAddress }) => {
		const form = await request.formData();
		const asked = askedTarget(String(form.get('redirectTo') ?? '') || null);

		const parsed = v.safeParse(signInSchema, {
			email: form.get('email'),
			password: form.get('password')
		});
		if (!parsed.success) {
			return fail(400, {
				email: String(form.get('email') ?? ''),
				errors: fieldErrors(parsed.issues)
			});
		}

		const { email, password } = parsed.output;
		const response = await getAuth().api.signInEmail({
			headers: request.headers,
			body: { email, password },
			asResponse: true
		});
		const outcome = await readAuth<{
			token?: string;
			twoFactorRedirect?: boolean;
			user?: { id: string };
		}>(response);

		if (!outcome.ok) {
			recordAudit(getDb(), systemClock, {
				action: 'auth.signin.failed',
				actorEmail: email,
				ip: readAddress(getClientAddress),
				userAgent: request.headers.get('user-agent'),
				// The library's reason, for an operator reading the trail. The
				// person at the keyboard is told only that it did not match.
				meta: { reason: outcome.code ?? 'unknown' }
			});
			const errors: Record<string, string> = { form: m.sign_in_refused() };
			return fail(400, { email, errors });
		}

		// The session — or, when a second factor is enrolled, the challenge cookie.
		applyAuthCookies(outcome.response, cookies);

		if (outcome.data?.twoFactorRedirect) {
			const next = new URL('/sign-in/two-factor', url);
			if (asked) next.searchParams.set('redirectTo', asked);
			redirect(303, `${next.pathname}${next.search}`);
		}

		if (outcome.data?.token) {
			stampAbsoluteExpiry(getDb(), outcome.data.token, systemClock.now());
		}

		const userId = outcome.data?.user?.id;
		redirect(303, asked ?? (userId ? landingFor(getDb(), userId) : '/'));
	}
};
