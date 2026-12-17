import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { randomUUID } from 'node:crypto';
import { assertConfigOrExit, getConfig } from '#lib/server/config.ts';
import { getDb, initDatabase } from '#lib/server/db/index.ts';
import { getLogger } from '#lib/server/logger.ts';
import { securityHeaders } from '#lib/server/http/security-headers.ts';
import { baseLocale, localeOf, withLocale } from '#lib/server/locale.ts';
import { isShared, readAddress } from '#lib/server/http/client-address.ts';
import {
	isExemptFromRateLimit,
	rateLimitRequest,
	returnAttempt,
	type RateLimitContext
} from '#lib/server/http/rate-limit-request.ts';
import { recordError } from '#lib/server/services/errors.ts';
import { resolveActor } from '#lib/server/auth/session.ts';
import { requirePlatformAdmin } from '#lib/server/auth/admin.ts';
import {
	invitationLocale,
	joinLocale,
	publicLocale,
	resolveTenant,
	signInLocale
} from '#lib/server/http/resolve-tenant.ts';
import { handlers } from '#lib/server/jobs/handlers.ts';
import { enqueueOnce, startWorker } from '#lib/server/jobs/index.ts';
import { enqueueRereadIfNeeded } from '#lib/server/documents/reread.ts';
import { systemClock } from '#lib/server/clock.ts';

/**
 * Validated before the server accepts a single request. A misconfigured instance
 * must fail loudly at boot rather than quietly at the first freeze.
 * docs/00-architecture.md §10.
 *
 * In development it throws instead of exiting. Both say the same thing, but a
 * process that dies takes the dev server with it, so every attempt to fix the
 * `.env` costs a restart — and the message scrolls away behind the restart.
 * Throwing puts it on the error overlay and leaves the server running to pick up
 * the fix. In production, exiting non-zero is the whole point: an instance that
 * boots misconfigured is one that loses records later.
 */
const config = import.meta.env.DEV ? getConfig() : assertConfigOrExit();
const log = getLogger();

// Single-instance only — see initDatabase().
const db = initDatabase();

// The in-process worker. docs/00-architecture.md §6: one instance, so starting it
// here is correct; a second instance would need this moved out.
if (!config.isTest) {
	startWorker(db, handlers, { intervalMs: 5_000 });
	// Both re-arm themselves, so booting only has to *start* each chain — and
	// must start it only if it is not already running. Enqueueing unconditionally
	// gave every restart its own chain, which for the digest means one more copy
	// of the weekly mail to every member of every community, permanently.
	enqueueOnce(db, systemClock, { kind: 'prune-rate-limits' });
	enqueueOnce(db, systemClock, { kind: 'purge-communities' });
	// Straight away: nobody is mailed on boot, because a member is only due past
	// 07:00 on their own day and once a week (digest.ts).
	enqueueOnce(db, systemClock, { kind: 'digest' });
	// Immediately: anything whose exception ran out while the
	// instance was down should stop being hidden as soon as it is up, not an
	// hour later.
	enqueueOnce(db, systemClock, { kind: 'expire-exceptions' });
	enqueueOnce(db, systemClock, { kind: 'notification-sweep' });
	enqueueOnce(db, systemClock, { kind: 'clean-exports' });
	enqueueOnce(db, systemClock, { kind: 'sweep-errors' });
	// One-off, and only when a document was read by an older reader than this
	// build carries — see documents/reread.ts.
	enqueueRereadIfNeeded(db, systemClock);
}

/** Said once: it is about the deployment, not about the request that showed it. */
let warnedOfSharedAddress = false;

export const handle: Handle = async ({ event, resolve }) => {
	// The request id is safe to show a user: it is how a bug report finds its
	// way to the log lines, and it discloses nothing.
	const requestId = randomUUID();

	event.locals.requestId = requestId;
	event.locals.log = log.child({ requestId, route: event.route.id ?? event.url.pathname });

	const address = readAddress(event.getClientAddress);
	if (
		config.isProduction &&
		!warnedOfSharedAddress &&
		isShared(address) &&
		!isExemptFromRateLimit(event.url.pathname)
	) {
		warnedOfSharedAddress = true;
		log.warn(
			{ address },
			'no client address: every visitor shares one rate limit. Behind a proxy, set ADDRESS_HEADER (README, Deployment)'
		);
	}

	// Identity, before the tenant. The community is resolved per route from the
	// URL (docs/04-security.md §2), never from anything the session carries.
	const actor = await resolveActor(db, event.request, systemClock.now());
	event.locals.user = actor?.user ?? null;
	event.locals.sessionId = actor?.sessionId ?? null;
	if (actor) {
		event.locals.log = event.locals.log.child({ userId: actor.user.id });
	}

	// The first of three admin checks (docs/05-admin-console.md §5). Doing it here
	// means an unguarded admin route never even runs.
	if (event.url.pathname.startsWith('/admin')) {
		requirePlatformAdmin(event.locals.user, event.url.pathname);
	}

	const arrivedAt = systemClock.now();
	const limited: RateLimitContext = {
		db,
		// One moment for the whole request, so an attempt is given back to the
		// window it was counted in.
		clock: { now: () => arrivedAt },
		pathname: event.url.pathname,
		method: event.request.method,
		clientAddress: address,
		userId: event.locals.user?.id ?? null,
		userAgent: event.request.headers.get('user-agent'),
		acceptLanguage: event.request.headers.get('accept-language'),
		formAction: event.request.headers.get('x-sveltekit-action') === 'true',
		limit: config.REQUESTS_PER_MINUTE,
		authLimit: config.AUTH_ATTEMPTS_PER_15MIN,
		requestId
	};
	const refusal = rateLimitRequest(limited);
	if (refusal) {
		event.locals.log.warn({ path: event.url.pathname }, 'rate limited');
		return refusal;
	}

	// Tenant resolution, before the route runs — so an action and a load get the
	// same answer. docs/01 §5. After the limiter rather than before it: this does
	// database work and can answer 404, and a slug guess that never reaches the
	// limiter is a slug guess nothing meters.
	resolveTenant(event, db, systemClock);

	const startedAt = performance.now();

	/**
	 * The language, after the tenant and around everything that renders.
	 *
	 * After, because the locale is the community's and there is no community
	 * before `resolveTenant`. Around, because message functions are called deep
	 * inside components and a value passed down by hand is a value somebody
	 * forgets to pass.
	 *
	 * `publicLocale` is the third source rather than an afterthought: the public
	 * group has no `Ctx` and no membership, so without it every published page
	 * answered in English however the community works. `invitationLocale` is the
	 * fourth for the same reason and one screen earlier — the person reading an
	 * invitation is not a member yet, and that is no reason to greet them in a
	 * language their community does not use. `signInLocale` is last: the sign-in
	 * screens have no community at all, and there the browser is asked.
	 */
	const locale = localeOf(
		event.locals.ctx?.community.locale ??
			event.locals.community?.locale ??
			publicLocale(event, db) ??
			invitationLocale(event, db, systemClock) ??
			joinLocale(event, db) ??
			signInLocale(event) ??
			baseLocale
	);
	const response = await withLocale(locale, event.url.origin, () =>
		resolve(event, {
			// The document says which language it is in, so a screen reader reads a
			// German page with German pronunciation. WCAG 3.1.1.
			transformPageChunk: ({ html }) => html.replace('%lang%', locale)
		})
	);
	returnAttempt(limited, response);

	// The same sign-in URL answers in more than one language, chosen by header.
	if (/^\/sign-in(\/|$)/.test(event.url.pathname)) {
		response.headers.append('vary', 'Accept-Language');
	}

	// CSP is set by SvelteKit from svelte.config.js, which nonces its own inline
	// scripts. Everything else is set here.
	for (const [name, value] of Object.entries(
		securityHeaders({ isProduction: config.isProduction })
	)) {
		response.headers.set(name, value);
	}
	response.headers.set('X-Request-Id', requestId);

	event.locals.log.info(
		{ status: response.status, ms: Math.round(performance.now() - startedAt) },
		'request'
	);

	return response;
};

/**
 * docs/01-server-client-contract.md §4: an unexpected error returns a generic
 * message and the request id — never a stack trace, SQL, a file path, or
 * exception text. The detail goes to the log against that same id.
 *
 * Since SvelteKit 3 every error passes through here, not only unexpected ones.
 * An `error(403, …)` a service threw on purpose (`kind: 'app'`) and a route
 * SvelteKit could not find (`kind: 'framework'`) keep their own status and
 * message; they only gain the request id. Only an `unknown` error, or a
 * framework one SvelteKit itself reports as a 5xx, is logged and replaced.
 */
export const handleError: HandleServerError = ({ kind, error, event }) => {
	const requestId = event.locals.requestId ?? 'unknown';
	// Thrown on purpose: its status and message are already what the visitor
	// should see.
	if (kind === 'app') return { requestId };
	const status = kind === 'unknown' ? 500 : error.status;
	if (status < 500) return { requestId };

	(event.locals.log ?? log).error(
		{ requestId, err: error instanceof Error ? error.message : String(error), status },
		'unhandled error'
	);

	/**
	 * And on the instance, where an operator will actually look.
	 *
	 * Wrapped, because recording a failure must not become one: if the database
	 * is what broke, this write fails too, and the visitor still gets their
	 * generic page and their request id.
	 */
	try {
		recordError(getDb(), {
			error,
			route: event.route.id,
			requestId,
			communityId: event.locals.community?.id ?? null,
			now: systemClock.now()
		});
	} catch (problem) {
		(event.locals.log ?? log).warn(
			{ requestId, err: problem instanceof Error ? problem.message : String(problem) },
			'could not record the error'
		);
	}

	return { message: 'Something went wrong on our side.', requestId };
};
