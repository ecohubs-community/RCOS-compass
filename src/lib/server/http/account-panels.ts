import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import * as v from 'valibot';
import { readAuth } from '#lib/server/auth/api.ts';
import { getAuth } from '#lib/server/auth/auth.ts';
import { applyAuthCookies } from '#lib/server/auth/cookies.ts';
import { hasPassword, setFirstPassword } from '#lib/server/auth/join-account.ts';
import { stampAbsoluteExpiry } from '#lib/server/auth/session.ts';
import {
	beginEnrolment,
	confirmEnrolment,
	manualEntryKey,
	removeEnrolment,
	twoFactorState
} from '#lib/server/auth/two-factor.ts';
import { systemClock } from '#lib/server/clock.ts';
import { getConfig, isPlatformAdmin } from '#lib/server/config.ts';
import { getDb } from '#lib/server/db/index.ts';
import { run } from '#lib/server/http/form-action.ts';
import * as m from '#lib/paraglide/messages.js';
import { erasureSummary, renamePerson } from '#lib/server/services/account.ts';
import { recordAudit } from '#lib/server/services/audit.ts';
import { erasePerson } from '#lib/server/services/erasure.ts';
import { setPersonTimeZone, timeZoneChoices } from '#lib/server/services/time-zone.ts';
import { passwordSchema, totpCodeSchema } from '#lib/shared/schemas/auth.ts';
import { newPasswordSchema } from '#lib/shared/schemas/invitations.ts';
import { readAddress } from './client-address.js';

/**
 * The three panels about the person rather than the community — Account,
 * Two-factor authentication, Time zone — shared by the two places they are
 * shown: a community's settings, and the admin console's for an instance admin
 * who may belong to no community at all.
 *
 * Loads and actions only; each route still decides who may reach it. Every one
 * of them acts on `locals.user` and nothing else: no id is ever read from a form.
 */

type Event = RequestEvent;

function requireUser(event: Event) {
	if (!event.locals.user) {
		redirect(303, `/sign-in?redirectTo=${encodeURIComponent(event.url.pathname)}`);
	}
	return event.locals.user;
}

export const accountPanel = {
	load: (event: Event) => {
		const user = requireUser(event);
		return {
			email: user.email,
			name: user.name,
			hasPassword: hasPassword(getDb(), user.id),
			...erasureSummary(getDb(), user.id)
		};
	},

	actions: {
		rename: async (event: Event) => {
			const user = requireUser(event);
			const form = await event.request.formData();
			return run('name', () => {
				// Read again by the page rendered in this same response: without it a
				// form posted without JavaScript shows the old name right after saving.
				user.name = renamePerson(getDb(), user.id, form.get('name'), systemClock.now());
			});
		},

		/**
		 * Choose a first password, or change the one there is.
		 *
		 * An account that signs in by link (`pnpm admin:create`, a join that never
		 * chose one) has none to be asked for, so the first one is set with only the
		 * session. Changing an existing one asks for it, and signs out every other
		 * device: whoever knew the old password is not left holding a session.
		 */
		password: async (event: Event) => {
			const user = requireUser(event);
			const form = await event.request.formData();
			const next = v.safeParse(newPasswordSchema, form.get('newPassword'));
			if (!next.success) {
				return fail(400, { step: 'password', error: next.issues[0].message });
			}
			const audit = {
				actorId: user.id,
				actorEmail: user.email,
				ip: readAddress(event.getClientAddress),
				userAgent: event.request.headers.get('user-agent')
			};

			if (!hasPassword(getDb(), user.id)) {
				await setFirstPassword(getDb(), user.id, next.output);
				recordAudit(getDb(), systemClock, { action: 'auth.password.set', ...audit });
				return { step: 'password' };
			}

			const current = v.safeParse(passwordSchema, form.get('currentPassword'));
			if (!current.success) {
				return fail(400, { step: 'password', error: m.account_password_error_current() });
			}
			const outcome = await readAuth<{ token?: string | null }>(
				await getAuth().api.changePassword({
					headers: event.request.headers,
					body: {
						currentPassword: current.output,
						newPassword: next.output,
						revokeOtherSessions: true
					},
					asResponse: true
				})
			);
			if (!outcome.ok) {
				return fail(400, { step: 'password', error: m.account_password_error_current() });
			}
			// The library replaced this device's session along with the others.
			applyAuthCookies(outcome.response, event.cookies);
			if (outcome.data?.token) {
				stampAbsoluteExpiry(getDb(), outcome.data.token, systemClock.now());
			}
			recordAudit(getDb(), systemClock, { action: 'auth.password.changed', ...audit });
			return { step: 'password' };
		},

		erase: async (event: Event) => {
			const user = requireUser(event);
			const form = await event.request.formData();
			// Typed confirmation, like every other irreversible act in the product.
			if (
				String(form.get('confirm') ?? '')
					.trim()
					.toLowerCase() !== 'erase'
			) {
				return fail(400, { step: 'erase', error: m.account_erase_error_confirm() });
			}

			try {
				erasePerson(getDb(), { userId: user.id, actorId: user.id, now: systemClock.now() });
			} catch (problem) {
				const http = problem as { status?: number; body?: { message?: string } };
				if (http.status === 409) {
					return fail(409, { step: 'erase', error: http.body?.message ?? '' });
				}
				throw problem;
			}

			// Their session is gone with everything else; the sign-out route clears the
			// cookie so the browser is not left holding a token for nothing.
			redirect(303, '/sign-out');
		}
	}
};

export const timeZonePanel = {
	load: (event: Event) => ({
		timeZone: requireUser(event).timeZone,
		timeZones: timeZoneChoices()
	}),

	actions: {
		/** The zone the person chose from the list, or "use this device's". */
		setTimeZone: async (event: Event) => {
			const user = requireUser(event);
			const form = await event.request.formData();
			const zone = String(form.get('timeZone') ?? '');
			return run('timeZone', () => {
				setPersonTimeZone(getDb(), user.id, zone, systemClock.now());
				// As with the name: the page rendered in this response reads it again.
				user.timeZone = zone;
			});
		}
	}
};

/**
 * Enrolling a second factor. openspec `authentication` — "Platform admins must
 * hold a second factor".
 *
 * Enrolment is two steps on purpose. Step one mints a secret and leaves it
 * unverified; step two proves a code from the app matches it. An enrolment
 * abandoned halfway locks nobody out, because an unverified factor is not one.
 *
 * Refusals are the panel's own messages rather than the schemas': those are
 * shared with the sign-in screens, which are English, and this panel speaks the
 * community's language.
 */

export const twoFactorPanel = {
	load: (event: Event) => {
		const user = requireUser(event);
		return {
			email: user.email,
			state: twoFactorState(user),
			/**
			 * Whether this account is *required* to hold a factor, so the page can say
			 * why. Told only to the person whose address it is.
			 */
			required: isPlatformAdmin(user.email, user.emailVerified, getConfig().adminEmails)
		};
	},

	actions: {
		/** Mint a secret and recovery codes. Nothing is required of the user yet. */
		begin: async (event: Event) => {
			const user = requireUser(event);
			const form = await event.request.formData();
			const state = twoFactorState(user);

			let password: string | undefined;
			if (state.requiresPassword) {
				const parsed = v.safeParse(passwordSchema, form.get('password'));
				if (!parsed.success) {
					return fail(400, { step: 'begin', error: m.two_factor_error_password_missing() });
				}
				password = parsed.output;
			}

			const outcome = await beginEnrolment(event.request.headers, password);
			if (!outcome.ok) return fail(400, { step: 'begin', error: m.two_factor_error_password() });

			return {
				step: 'confirm' as const,
				totpURI: outcome.data.totpURI,
				manualKey: manualEntryKey(outcome.data.totpURI),
				// Shown once. They are not recoverable — starting again is the remedy.
				backupCodes: outcome.data.backupCodes
			};
		},

		/** Prove the app holds the same secret. Only now is the factor real. */
		confirm: async (event: Event) => {
			const user = requireUser(event);
			const form = await event.request.formData();

			const parsed = v.safeParse(totpCodeSchema, form.get('code'));
			if (!parsed.success) {
				return fail(400, { step: 'confirm', error: m.two_factor_error_code_shape() });
			}

			const outcome = await confirmEnrolment(event.request.headers, parsed.output);
			if (!outcome.ok) {
				return fail(400, { step: 'confirm', error: m.two_factor_error_code_mismatch() });
			}

			// Verifying rotates the session; the new one needs its own ceiling.
			applyAuthCookies(outcome.response, event.cookies);
			if (outcome.data?.token) {
				stampAbsoluteExpiry(getDb(), outcome.data.token, systemClock.now());
			}

			recordAudit(getDb(), systemClock, {
				action: 'auth.two_factor.enrolled',
				actorId: user.id,
				actorEmail: user.email,
				ip: readAddress(event.getClientAddress),
				userAgent: event.request.headers.get('user-agent')
			});

			redirect(303, `${event.url.pathname}?enrolled=1`);
		},

		/** Remove it. An admin who does this loses the console until they re-enrol. */
		remove: async (event: Event) => {
			const user = requireUser(event);
			const form = await event.request.formData();
			const state = twoFactorState(user);

			let password: string | undefined;
			if (state.requiresPassword) {
				const parsed = v.safeParse(passwordSchema, form.get('password'));
				if (!parsed.success) {
					return fail(400, { step: 'remove', error: m.two_factor_error_password_missing() });
				}
				password = parsed.output;
			}

			const outcome = await removeEnrolment(event.request.headers, password);
			if (!outcome.ok) return fail(400, { step: 'remove', error: m.two_factor_error_password() });

			applyAuthCookies(outcome.response, event.cookies);
			recordAudit(getDb(), systemClock, {
				action: 'auth.two_factor.removed',
				actorId: user.id,
				actorEmail: user.email,
				ip: readAddress(event.getClientAddress),
				userAgent: event.request.headers.get('user-agent')
			});

			redirect(303, event.url.pathname);
		}
	}
};
