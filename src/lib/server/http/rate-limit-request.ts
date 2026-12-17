import { json, text } from '@sveltejs/kit';
import * as m from '#lib/paraglide/messages.js';
import { parseSetCookie } from '../auth/cookies.js';
import type { Clock } from '../clock.js';
import type { Db } from '../db/index.js';
import { baseLocale, negotiateLocale } from '../locale.js';
import { checkRateLimit, releaseRateLimit } from '../rate-limit.js';
import { recordAudit } from '../services/audit.js';
import { readAsRouted } from './auth-path.js';

/**
 * The per-request rate-limit decision. docs/01-server-client-contract.md §5.
 *
 * Kept out of `hooks.server.ts` so it can be tested without booting the server:
 * the hook module migrates the database and starts the job worker on import,
 * which is the right thing for a server and the wrong thing for a test.
 */

/**
 * Exempt paths.
 *
 * `/healthz` so a container's own probe cannot lock the instance out, and built
 * assets because they are static files rather than work — counting them would
 * let one page load consume a dozen of a member's request budget.
 */
const EXEMPT_PREFIXES = ['/healthz', '/_app/', '/favicon'];

/**
 * The public surface is **not** exempt.
 *
 * It is the only part of the product reachable with no session, which makes it
 * the first thing a scraper finds. The general per-address bucket already
 * covers it at a ceiling generous enough that a search engine indexing a
 * community is never throttled — a second bucket for `/p/` would be a second
 * number to keep in step with the first, for no gain.
 */

/**
 * Paths where a request can be an attempt at a credential — a password, a
 * six-digit code, a recovery code — or can make an account: a join link's form
 * creates one and sends mail, and shares this ceiling rather than having its
 * own (`openspec/changes/pilot-blockers` D4). Only their POSTs are held to the tighter
 * ceiling; rendering the sign-in page is an ordinary request.
 */
const AUTH_PREFIXES = ['/sign-in', '/sign-up', '/reset-password', '/api/auth', '/join'];

/**
 * The Two-factor panel, wherever it is mounted: under any community's settings,
 * and in the admin console's. Its POSTs take a password or a six-digit code.
 */
const TWO_FACTOR_PANEL = /^\/(?:c\/[^/]+|admin)\/settings\/two-factor\/?$/;

/**
 * Where a mailed sign-in link is followed. A GET, so none of the above, and
 * still an attempt at a credential: the token in it is one.
 *
 * Five failures a minute is what better-auth's own limiter allowed, which is off
 * (`auth.ts`). It counted every link, so a sixth person signing in from one
 * house was refused along with whoever was guessing.
 */
const LINK_PATH = '/api/auth/magic-link/verify';
export const LINK_FAILURES_PER_MINUTE = 5;

const AUTH_WINDOW_MS = 15 * 60_000;
const LINK_WINDOW_MS = 60_000;
const GENERAL_WINDOW_MS = 60_000;

/**
 * Administrative actions. docs/05-admin-console.md §5.6.
 *
 * A ceiling on the widest-reaching account on the instance: sixty writes an hour
 * is far more than an operator does by hand and far less than a stolen session
 * needs to suspend every community on the box.
 */
const ADMIN_ACTIONS_PER_HOUR = 60;
const ADMIN_WINDOW_MS = 60 * 60_000;

export function isExemptFromRateLimit(pathname: string): boolean {
	return EXEMPT_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function isCredentialAttempt(pathname: string, method: string): boolean {
	if (method.toUpperCase() !== 'POST') return false;
	return (
		AUTH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)) ||
		TWO_FACTOR_PANEL.test(pathname)
	);
}

export function isLinkAttempt(pathname: string, method: string): boolean {
	return ['GET', 'HEAD'].includes(method.toUpperCase()) && readAsRouted(pathname) === LINK_PATH;
}

export function isAdminAction(pathname: string, method: string): boolean {
	if (method.toUpperCase() !== 'POST') return false;
	return pathname === '/admin' || pathname.startsWith('/admin/');
}

export type RateLimitContext = {
	db: Db;
	clock: Clock;
	pathname: string;
	method: string;
	clientAddress: string;
	/** Set once the session is resolved; absent for anonymous requests. */
	userId?: string | null;
	userAgent?: string | null;
	/** For the refusal itself: it is answered before any community is known. */
	acceptLanguage?: string | null;
	/** A form sent by `use:enhance`, which can only show JSON. */
	formAction?: boolean;
	limit: number;
	authLimit: number;
	requestId: string;
};

function refuse(context: RateLimitContext, resetAt: number): Response {
	const retryAfter = Math.max(1, Math.ceil((resetAt - context.clock.now()) / 1000));
	const locale = negotiateLocale(context.acceptLanguage) ?? baseLocale;
	const message = m.rate_limited({ minutes: Math.ceil(retryAfter / 60) }, { locale });
	const headers = {
		'Retry-After': String(retryAfter),
		'X-Request-Id': context.requestId,
		'Content-Language': locale
	};
	// SvelteKit shows this shape on the application's own error page.
	if (context.formAction) {
		return json({ message, requestId: context.requestId }, { status: 429, headers });
	}
	return text(message, {
		status: 429,
		headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' }
	});
}

/**
 * Somebody following a link gets a page rather than a status: the sign-in page,
 * which says to wait and open the link again. It was never tried, so it still
 * works.
 */
function refuseLink(context: RateLimitContext, resetAt: number): Response {
	const refusal = refuse(context, resetAt);
	const headers = new Headers(refusal.headers);
	headers.delete('Content-Type');
	headers.set('Location', '/sign-in?busy');
	return new Response(null, { status: 303, headers });
}

/** The bucket an attempt at a credential is counted in, or null for anything else. */
function attemptBucket(context: RateLimitContext) {
	if (isCredentialAttempt(context.pathname, context.method)) {
		return {
			key: `auth:ip:${context.clientAddress}`,
			limit: context.authLimit,
			windowMs: AUTH_WINDOW_MS,
			refuse
		};
	}
	if (isLinkAttempt(context.pathname, context.method)) {
		return {
			key: `link:ip:${context.clientAddress}`,
			limit: LINK_FAILURES_PER_MINUTE,
			windowMs: LINK_WINDOW_MS,
			refuse: refuseLink
		};
	}
	return null;
}

/** Whether a response signs somebody in. Deleting the cookie sends it empty. */
function startsSession(response: Response): boolean {
	return response.headers.getSetCookie().some((header) => {
		const cookie = parseSetCookie(header);
		return Boolean(cookie?.name.endsWith('.session_token') && cookie.value);
	});
}

/**
 * Give back an attempt that ended in a session.
 *
 * What these ceilings make expensive is guessing, and whoever signed in was not
 * guessing. Counting them too would refuse the eleventh member of a community
 * signing in together on one connection. Only its own attempt is given back, so
 * an account of one's own buys no extra guesses; and it is counted first and
 * returned after, so a burst sent at once is held to the ceiling as well.
 */
export function returnAttempt(context: RateLimitContext, response: Response): void {
	const bucket = attemptBucket(context);
	if (bucket && response.status < 400 && startsSession(response)) {
		releaseRateLimit(context.db, context.clock, bucket);
	}
}

/**
 * Returns a refusal to send, or null to continue.
 *
 * The only limiter there is: the library's is off (`auth.ts`), because it would
 * count by an address this application did not choose. Checked in order and
 * stopping at the first refusal:
 *
 *  - **credential attempts**, per IP, at the tight ceilings — these make
 *    password, code and link guessing expensive, and are the only ones written
 *    to the audit trail. {@link returnAttempt} gives back the ones that worked;
 *  - **per IP**, the general ceiling — one address cannot occupy the instance;
 *  - **administrative writes**, per admin account, at sixty an hour;
 *  - **per account**, the same ceiling — so one member behind a shared address
 *    (a co-housing project on one connection is the normal case here) cannot
 *    spend everyone else's budget. docs/04-security.md §5.3 asks for exactly
 *    this shape for AI work; it is the same shape here.
 */
export function rateLimitRequest(context: RateLimitContext): Response | null {
	if (isExemptFromRateLimit(context.pathname)) return null;

	const bucket = attemptBucket(context);
	if (bucket) {
		const attempt = checkRateLimit(context.db, context.clock, bucket);
		if (!attempt.allowed) {
			// Recorded once per refused request: a burst against one address is
			// the thing an operator wants to be able to see afterwards.
			recordAudit(context.db, context.clock, {
				action: 'auth.signin.rate_limited',
				actorId: context.userId ?? null,
				ip: context.clientAddress,
				userAgent: context.userAgent ?? null,
				meta: { path: context.pathname }
			});
			return bucket.refuse(context, attempt.resetAt);
		}
	}

	if (context.userId && isAdminAction(context.pathname, context.method)) {
		const byAdmin = checkRateLimit(context.db, context.clock, {
			key: `admin:user:${context.userId}`,
			limit: ADMIN_ACTIONS_PER_HOUR,
			windowMs: ADMIN_WINDOW_MS
		});
		if (!byAdmin.allowed) return refuse(context, byAdmin.resetAt);
	}

	const byAddress = checkRateLimit(context.db, context.clock, {
		key: `request:ip:${context.clientAddress}`,
		limit: context.limit,
		windowMs: GENERAL_WINDOW_MS
	});
	if (!byAddress.allowed) return refuse(context, byAddress.resetAt);

	if (context.userId) {
		const byUser = checkRateLimit(context.db, context.clock, {
			key: `request:user:${context.userId}`,
			limit: context.limit,
			windowMs: GENERAL_WINDOW_MS
		});
		if (!byUser.allowed) return refuse(context, byUser.resetAt);
	}

	return null;
}
