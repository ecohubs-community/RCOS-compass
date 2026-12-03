import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAuth, resetAuthForTests } from '../../src/lib/server/auth/auth.js';
import { setDbForTests, type Db } from '../../src/lib/server/db/index.js';
import { auditEvent } from '../../src/lib/server/db/schema/index.js';
import { session, user } from '../../src/lib/server/db/schema/auth.js';
import { accountPanel } from '../../src/lib/server/http/account-panels.js';
import { createTestDb } from '../support/db.js';
import { makeUser } from '../support/factories.js';

/**
 * Choosing or changing a password from the account page — the same panel in a
 * community's settings and the admin console's (`specs/authentication`).
 */
let db: Db;
let cleanup: () => void;
let auth: ReturnType<typeof createAuth>;

beforeEach(() => {
	({ db, cleanup } = createTestDb());
	setDbForTests(db);
	resetAuthForTests();
	auth = createAuth(db);
});

afterEach(() => {
	setDbForTests(null);
	resetAuthForTests();
	cleanup();
});

const OLD = 'an-old-long-password';
const NEW = 'a-brand-new-long-password';

/** Sign in with a password, as a browser would; returns its cookie header. */
async function signIn(email: string, password: string): Promise<string | null> {
	const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
	if (!response.ok) return null;
	return response.headers
		.getSetCookie()
		.map((header) => header.split(';')[0])
		.join('; ');
}

async function withPassword() {
	await auth.api.signUpEmail({ body: { email: 'ana@example.org', password: OLD, name: 'Ana' } });
	db.update(user).set({ emailVerified: true }).where(eq(user.email, 'ana@example.org')).run();
	return db.select().from(user).where(eq(user.email, 'ana@example.org')).get()!;
}

function submit(who: typeof user.$inferSelect | null, fields: Record<string, string>, cookie = '') {
	const body = new FormData();
	for (const [key, value] of Object.entries(fields)) body.set(key, value);
	const url = new URL('http://localhost/c/x/settings/account?/password');
	const set: string[] = [];
	const event = {
		url,
		request: new Request(url, { method: 'POST', body, headers: { cookie } }),
		locals: { user: who },
		getClientAddress: () => '127.0.0.1',
		cookies: { get: () => undefined, set: (name: string) => set.push(name), delete() {} }
	};
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	return accountPanel.actions.password(event as any);
}

const audits = () => db.select({ action: auditEvent.action }).from(auditEvent).all();

describe('a first password, for an account that signs in by link', () => {
	it('is set without asking for one, and then signs in', async () => {
		const ana = makeUser(db, { email: 'ana@example.org' });

		expect(await submit(ana, { newPassword: NEW })).toEqual({ step: 'password' });

		expect(await signIn('ana@example.org', NEW)).not.toBeNull();
		expect(audits()).toEqual([{ action: 'auth.password.set' }]);
	});

	it('refuses one that is too short, and sets nothing', async () => {
		const ana = makeUser(db, { email: 'ana@example.org' });

		const result = (await submit(ana, { newPassword: 'short' })) as {
			status: number;
			data: { error: string };
		};

		expect(result.status).toBe(400);
		expect(result.data.error).toBeTruthy();
		expect(await signIn('ana@example.org', 'short')).toBeNull();
	});
});

describe('changing a password', () => {
	it('asks for the current one, and refuses a wrong one', async () => {
		const ana = await withPassword();
		const cookie = (await signIn('ana@example.org', OLD))!;

		const result = (await submit(
			ana,
			{ currentPassword: 'not-the-password', newPassword: NEW },
			cookie
		)) as { status: number };

		expect(result.status).toBe(400);
		expect(await signIn('ana@example.org', NEW)).toBeNull();
		expect(await signIn('ana@example.org', OLD)).not.toBeNull();
	});

	it('replaces it and signs every other device out', async () => {
		const ana = await withPassword();
		await signIn('ana@example.org', OLD); // another device
		const cookie = (await signIn('ana@example.org', OLD))!;
		expect(db.select().from(session).all()).toHaveLength(2);

		const result = await submit(ana, { currentPassword: OLD, newPassword: NEW }, cookie);

		expect(result).toEqual({ step: 'password' });
		expect(db.select().from(session).all()).toHaveLength(1);
		expect(await signIn('ana@example.org', OLD)).toBeNull();
		expect(await signIn('ana@example.org', NEW)).not.toBeNull();
		expect(audits()).toEqual([{ action: 'auth.password.changed' }]);
	});

	it('tells the page which form to show', async () => {
		const ana = await withPassword();
		const bob = makeUser(db, { email: 'bob@example.org' });
		const load = (who: typeof ana) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			accountPanel.load({ locals: { user: who }, url: new URL('http://localhost/') } as any);

		expect(load(ana).hasPassword).toBe(true);
		expect(load(bob).hasPassword).toBe(false);
	});
});

describe('without a session', () => {
	it('sends to sign-in and changes nothing', async () => {
		await expect(submit(null, { newPassword: NEW })).rejects.toMatchObject({ status: 303 });
		expect(audits()).toEqual([]);
	});
});
