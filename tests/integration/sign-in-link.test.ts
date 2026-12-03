import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetAuthForTests } from '../../src/lib/server/auth/auth.js';
import { setDbForTests, type Db } from '../../src/lib/server/db/index.js';
import {
	memoryTransport,
	resetMailTransportForTests,
	setMailTransportForTests
} from '../../src/lib/server/mail/index.js';
import { actions } from '../../src/routes/(account)/sign-in/+page.server.js';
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
