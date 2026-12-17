import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getAuth, resetAuthForTests } from '../../src/lib/server/auth/auth.js';
import { fixedClock } from '../../src/lib/server/clock.js';
import { getConfig } from '../../src/lib/server/config.js';
import { setDbForTests, type Db } from '../../src/lib/server/db/index.js';
import {
	LINK_FAILURES_PER_MINUTE,
	rateLimitRequest,
	returnAttempt
} from '../../src/lib/server/http/rate-limit-request.js';
import {
	memoryTransport,
	resetMailTransportForTests,
	setMailTransportForTests
} from '../../src/lib/server/mail/index.js';
import { listAudit } from '../../src/lib/server/services/audit.js';
import { GET, POST } from '../../src/routes/api/auth/[...all]/+server.js';
import { createTestDb } from '../support/db.js';
import { makeUser } from '../support/factories.js';

/**
 * A community signing in together, from one connection, and somebody guessing
 * from another. The limiter and the library's real endpoints, joined the way
 * `hooks.server.ts` joins them: ask, answer, settle.
 */
const START = Date.UTC(2026, 8, 2, 12, 0, 0);
const AUTH_LIMIT = 3;
const PASSWORD = 'a-long-enough-password';
let db: Db;
let cleanup: () => void;
let clock: ReturnType<typeof fixedClock>;
let mail: ReturnType<typeof memoryTransport>;

beforeEach(() => {
	({ db, cleanup } = createTestDb());
	setDbForTests(db);
	resetAuthForTests();
	mail = memoryTransport();
	setMailTransportForTests(mail);
	clock = fixedClock(START);
});

afterEach(() => {
	setDbForTests(null);
	resetAuthForTests();
	resetMailTransportForTests();
	cleanup();
});

const base = () => getConfig().PUBLIC_APP_URL.replace(/\/+$/, '');

async function visit(request: Request, clientAddress: string): Promise<Response> {
	const context = {
		db,
		clock,
		pathname: new URL(request.url).pathname,
		method: request.method,
		clientAddress,
		acceptLanguage: request.headers.get('accept-language'),
		limit: 10_000,
		authLimit: AUTH_LIMIT,
		requestId: 'req-1'
	};
	const refusal = rateLimitRequest(context);
	if (refusal) return refusal;
	const route = request.method === 'POST' ? POST : GET;
	const response = await route({ request } as Parameters<typeof route>[0]);
	returnAttempt(context, response);
	return response;
}

const signedIn = (response: Response) =>
	/session_token=[^;]/.test(response.headers.get('set-cookie') ?? '');

async function linkFor(email: string): Promise<string> {
	makeUser(db, { email });
	await getAuth().api.signInMagicLink({
		body: { email, callbackURL: '/', errorCallbackURL: '/sign-in' },
		headers: new Headers()
	});
	return mail.sent.at(-1)!.url!;
}

const guess = (n: number) => `${base()}/api/auth/magic-link/verify?token=guess-${n}&callbackURL=/`;
const follow = (url: string, from: string) => visit(new Request(url), from);

function password(email: string, value: string, from: string) {
	return visit(
		new Request(`${base()}/api/auth/sign-in/email`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: base() },
			body: JSON.stringify({ email, password: value })
		}),
		from
	);
}

describe('the library’s own limiter', () => {
	it('is off, because it cannot be told the address this application trusts', async () => {
		expect((await getAuth().$context).options.rateLimit?.enabled).toBe(false);
	});
});

describe('following sign-in links from one connection', () => {
	it('lets everybody in, however many they are', async () => {
		for (let i = 0; i < LINK_FAILURES_PER_MINUTE * 3; i += 1) {
			const response = await follow(await linkFor(`member-${i}@example.org`), '203.0.113.4');
			expect(signedIn(response), `member ${i}`).toBe(true);
		}
	});

	it('refuses somebody guessing at the ceiling the library had', async () => {
		for (let i = 0; i < LINK_FAILURES_PER_MINUTE; i += 1) {
			const response = await follow(guess(i), '198.51.100.7');
			expect(response.headers.get('location'), `guess ${i}`).toContain('error=');
		}

		const refused = await follow(guess(99), '198.51.100.7');

		expect(refused.headers.get('location')).toBe('/sign-in?busy');
		expect(Number(refused.headers.get('Retry-After'))).toBeGreaterThan(0);
		expect(LINK_FAILURES_PER_MINUTE).toBeLessThanOrEqual(5);
		expect(listAudit({ action: 'auth.signin.rate_limited' }, db)).toHaveLength(1);
	});

	it('is not refused for what somebody elsewhere did', async () => {
		for (let i = 0; i < 20; i += 1) await follow(guess(i), '198.51.100.7');
		const response = await follow(await linkFor('ana@example.org'), '203.0.113.4');
		expect(signedIn(response)).toBe(true);
	});

	it('does not use up a link it refuses', async () => {
		const link = await linkFor('ana@example.org');
		for (let i = 0; i < 20; i += 1) await follow(guess(i), '203.0.113.4');
		expect(signedIn(await follow(link, '203.0.113.4'))).toBe(false);

		clock.advance(60_000);

		expect(signedIn(await follow(link, '203.0.113.4'))).toBe(true);
	});

	it('counts the endpoint however its path is spelled', async () => {
		const spellings = [
			'/api/auth/magic-link/verify/',
			'/api/auth//magic-link/verify',
			'/api/auth/magic-link%2Fverify',
			'/api/auth/Magic-Link/verify'
		];
		for (const [i, pathname] of spellings.entries()) {
			const context = {
				db,
				clock,
				pathname,
				method: 'GET',
				clientAddress: `198.51.100.${i}`,
				limit: 10_000,
				authLimit: AUTH_LIMIT,
				requestId: 'req-1'
			};
			for (let n = 0; n < LINK_FAILURES_PER_MINUTE; n += 1) {
				expect(rateLimitRequest(context)).toBeNull();
			}
			expect(rateLimitRequest(context), pathname).not.toBeNull();
		}
	});
});

describe('signing in with a password from one connection', () => {
	beforeEach(async () => {
		await getAuth().api.signUpEmail({
			body: { email: 'ana@example.org', password: PASSWORD, name: 'Ana' }
		});
		const { user } = await import('../../src/lib/server/db/schema/auth.js');
		db.update(user).set({ emailVerified: true }).run();
	});

	it('does not count the ones that worked', async () => {
		for (let i = 0; i < AUTH_LIMIT + 2; i += 1) {
			const response = await password('ana@example.org', PASSWORD, '203.0.113.4');
			expect(signedIn(response), `sign-in ${i}`).toBe(true);
		}
	});

	it('counts every wrong one, whatever worked in between', async () => {
		// Somebody with an account of their own cannot buy guesses with it.
		for (let i = 0; i < AUTH_LIMIT; i += 1) {
			expect((await password('ana@example.org', `wrong-password-${i}`, '203.0.113.4')).status).toBe(
				401
			);
			if (i < AUTH_LIMIT - 1) await password('ana@example.org', PASSWORD, '203.0.113.4');
		}
		const refused = await password('ana@example.org', 'wrong-password-again', '203.0.113.4');
		expect(refused.status).toBe(429);
	});
});
