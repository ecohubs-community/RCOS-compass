import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getAuth, resetAuthForTests } from '../../src/lib/server/auth/auth.js';
import { getConfig } from '../../src/lib/server/config.js';
import { setDbForTests, type Db } from '../../src/lib/server/db/index.js';
import { verification } from '../../src/lib/server/db/schema/auth.js';
import {
	memoryTransport,
	resetMailTransportForTests,
	setMailTransportForTests
} from '../../src/lib/server/mail/index.js';
import { actions, load } from '../../src/routes/(account)/sign-in/+page.server.js';
import { createTestDb } from '../support/db.js';
import { makeUser } from '../support/factories.js';

/**
 * The sign-in page's "email me a link": the way in for an account with no
 * password (`pnpm admin:create`). `specs/platform-admin`.
 */
let db: Db;
let cleanup: () => void;
let mail: ReturnType<typeof memoryTransport>;

beforeEach(() => {
	({ db, cleanup } = createTestDb());
	setDbForTests(db);
	resetAuthForTests();
	mail = memoryTransport();
	setMailTransportForTests(mail);
});

afterEach(() => {
	setDbForTests(null);
	resetAuthForTests();
	resetMailTransportForTests();
	cleanup();
});

async function askForLink(fields: Record<string, string>) {
	const body = new FormData();
	for (const [key, value] of Object.entries(fields)) body.set(key, value);
	const url = new URL('http://localhost/sign-in?/link');
	const event = {
		url,
		request: new Request(url, { method: 'POST', body }),
		locals: { user: null },
		getClientAddress: () => '127.0.0.1',
		cookies: { get: () => undefined, set() {}, delete() {} }
	};
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	return (actions.link as any)(event);
}

describe('asking for a sign-in link from the sign-in page', () => {
	it('mails a link to an account that has no password', async () => {
		makeUser(db, { email: 'ana@example.org' });

		const result = await askForLink({ email: ' Ana@Example.org ', redirectTo: '' });

		expect(result).toEqual({ email: 'ana@example.org', linkSent: true });
		expect(mail.sent.map((m) => m.subject)).toEqual(['Your sign-in link']);
	});

	it('answers an address with no account exactly the same', async () => {
		const result = await askForLink({ email: 'stranger@example.org', redirectTo: '' });

		expect(result).toEqual({ email: 'stranger@example.org', linkSent: true });
	});

	it('refuses something that is not an address, and sends nothing', async () => {
		const result = await askForLink({ email: 'not-an-address', redirectTo: '' });

		expect(result.status).toBe(400);
		expect(result.data.errors.email).toBeTruthy();
		expect(mail.sent).toEqual([]);
	});
});

describe('a sign-in link that no longer works', () => {
	/** Follow the newest mailed link through the library's own endpoint. */
	async function follow() {
		const response = await getAuth().handler(new Request(mail.sent.at(-1)!.url!));
		return {
			signedIn: /session_token=[^;]/.test(response.headers.get('set-cookie') ?? ''),
			landsOn: new URL(response.headers.get('location')!, getConfig().PUBLIC_APP_URL)
		};
	}
	const open = (url: URL) =>
		(load as unknown as (event: unknown) => { redirectTo: string; linkProblem: string | null })({
			url,
			locals: { user: null }
		});

	it('leads a first visit to the front page, as before', async () => {
		makeUser(db, { email: 'ana@example.org' });
		await askForLink({ email: 'ana@example.org', redirectTo: '' });
		const first = await follow();
		expect(first.signedIn).toBe(true);
		expect(`${first.landsOn.pathname}${first.landsOn.search}`).toBe('/');
	});

	it('comes back to the sign-in page, which says so, when it was used', async () => {
		makeUser(db, { email: 'ana@example.org' });
		await askForLink({ email: 'ana@example.org', redirectTo: '' });
		await follow();

		const again = await follow();

		expect(again.signedIn).toBe(false);
		expect(again.landsOn.pathname).toBe('/sign-in');
		const data = open(again.landsOn);
		expect(data).toEqual({ redirectTo: '', linkProblem: 'failed' });
	});

	it('keeps where the person was going, whatever is in it', async () => {
		makeUser(db, { email: 'ana@example.org' });
		const going = '/c/valle-verde/search?q=quiet%20hours&kind=decision';
		await askForLink({ email: 'ana@example.org', redirectTo: going });
		db.update(verification)
			.set({ expiresAt: new Date(Date.UTC(2020, 0, 1)) })
			.run();

		const late = await follow();

		expect(late.landsOn.pathname).toBe('/sign-in');
		expect(open(late.landsOn)).toEqual({ redirectTo: going, linkProblem: 'failed' });
	});

	it('says the same to an address with no account as to a used link', async () => {
		makeUser(db, { email: 'ana@example.org' });
		await askForLink({ email: 'ana@example.org', redirectTo: '' });
		await follow();
		const used = open((await follow()).landsOn);

		await askForLink({ email: 'stranger@example.org', redirectTo: '' });
		const unknown = await follow();

		expect(unknown.signedIn).toBe(false);
		expect(open(unknown.landsOn)).toEqual(used);
	});

	it('is told apart from one that was never tried', () => {
		expect(open(new URL('http://localhost/sign-in?busy'))).toEqual({
			redirectTo: '',
			linkProblem: 'busy'
		});
	});

	it('is not mentioned on an ordinary visit', () => {
		expect(open(new URL('http://localhost/sign-in'))).toEqual({
			redirectTo: '',
			linkProblem: null
		});
	});
});
