import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isPlatformAdmin } from '../../src/lib/server/config.js';
import { adminEmails, createAdmins } from '../../scripts/create-admins.mjs';

/**
 * `pnpm admin:create`: the way into a new instance, from the server's shell.
 * `specs/platform-admin`.
 */
const ROOT = join(import.meta.dirname, '../..');
const NOW = Date.UTC(2026, 11, 3, 12, 0, 0);

let dir: string;
let path: string;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'compass-admins-'));
	path = join(dir, 'compass.db');
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

type Row = { email: string; email_verified: number };
const users = (): Row[] => {
	const db = new Database(path, { readonly: true });
	try {
		return db.prepare('select email, email_verified from user order by email').all() as Row[];
	} finally {
		db.close();
	}
};

describe('creating the admins of a new instance', () => {
	it('creates a verified account for every address, on a database nobody has opened', () => {
		const result = createAdmins(path, ['ana@example.org', 'ops@example.org'], NOW);

		expect(result).toEqual({ created: ['ana@example.org', 'ops@example.org'], existing: [] });
		expect(users()).toEqual([
			{ email: 'ana@example.org', email_verified: 1 },
			{ email: 'ops@example.org', email_verified: 1 }
		]);
		// What the admin gate reads: a verified address in the list.
		expect(isPlatformAdmin('ana@example.org', true, ['ana@example.org'])).toBe(true);
	});

	it('leaves an existing account exactly as it is, and creates only the missing one', () => {
		createAdmins(path, ['ana@example.org'], NOW);
		const db = new Database(path);
		db.prepare("update user set email_verified = 0 where email = 'ana@example.org'").run();
		db.close();

		const result = createAdmins(path, ['ana@example.org', 'ops@example.org'], NOW);

		expect(result).toEqual({ created: ['ops@example.org'], existing: ['ana@example.org'] });
		expect(users()).toEqual([
			{ email: 'ana@example.org', email_verified: 0 },
			{ email: 'ops@example.org', email_verified: 1 }
		]);
	});

	it('reads ADMIN_EMAILS as the server does: trimmed, lower-case, once each', () => {
		expect(adminEmails(' Ana@Example.org, ops@example.org,,ana@example.org ')).toEqual([
			'ana@example.org',
			'ops@example.org'
		]);
		expect(adminEmails('')).toEqual([]);
		expect(adminEmails(undefined)).toEqual([]);
	});

	it('runs as a command, and refuses without a database or anybody to create', () => {
		const run = (env: Record<string, string>) =>
			execFileSync(process.execPath, ['scripts/create-admins.mjs'], {
				cwd: ROOT,
				// Only what the command reads, so a developer's .env cannot leak in.
				// eslint-disable-next-line no-restricted-properties -- a child process needs PATH
				env: { PATH: process.env.PATH ?? '', ...env },
				encoding: 'utf8',
				stdio: ['ignore', 'pipe', 'pipe']
			});

		expect(run({ DATABASE_URL: `file:${path}`, ADMIN_EMAILS: 'ana@example.org' })).toContain(
			'created  ana@example.org'
		);
		expect(run({ DATABASE_URL: `file:${path}`, ADMIN_EMAILS: 'ana@example.org' })).toContain(
			'exists   ana@example.org'
		);
		expect(() => run({ ADMIN_EMAILS: 'ana@example.org' })).toThrow(/DATABASE_URL/);
		expect(() => run({ DATABASE_URL: `file:${path}`, ADMIN_EMAILS: '' })).toThrow(/ADMIN_EMAILS/);
	});
});
