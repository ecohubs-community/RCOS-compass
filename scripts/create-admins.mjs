#!/usr/bin/env node
/**
 * Create an account for every address in ADMIN_EMAILS that has none.
 *
 * A new instance has no way in: accounts come only from an invitation or a join
 * link, and a sign-in link to an address with no account signs nobody in
 * (`disableSignUp` in `src/lib/server/auth/auth.ts`). ADMIN_EMAILS grants admin
 * rights to an account; it never made one. This makes the first ones, from the
 * server's own shell, so sign-up stays closed to everybody else.
 *
 * Each account is created with its address already verified — the operator who
 * set ADMIN_EMAILS vouched for it — and no password. The person signs in with a
 * sign-in link and enrols a second factor before `/admin` opens.
 *
 * Idempotent: an existing account is left exactly as it is, verified or not and
 * erased or not. Run it again after adding an address; nothing else changes.
 *
 * Plain `.mjs` for the reason `migrate.mjs` gives: it runs on the server, after
 * `pnpm prune --prod`, with only the production dependencies, and cannot load the
 * application's TypeScript. It migrates first, as the server does at boot, so it
 * works on a database the server has not opened yet.
 */
import Database from 'better-sqlite3';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { v7 as uuidv7 } from 'uuid';

/** The columns this tool writes; the rest keep their defaults. */
const user = sqliteTable('user', {
	id: text('id').primaryKey(),
	email: text('email').notNull(),
	emailVerified: integer('email_verified', { mode: 'boolean' }).notNull(),
	createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull()
});

/**
 * The same reading of ADMIN_EMAILS as `config.ts`: comma-separated, trimmed, lower-case.
 * @param {string | undefined} raw
 * @returns {string[]}
 */
export function adminEmails(raw) {
	return [
		...new Set(
			(raw ?? '')
				.split(',')
				.map((/** @type {string} */ entry) => entry.trim().toLowerCase())
				.filter(Boolean)
		)
	];
}

/**
 * Returns `{ created, existing }`, each a list of addresses.
 * @param {string} databasePath
 * @param {string[]} emails
 * @param {number} [now]
 */
export function createAdmins(databasePath, emails, now = Date.now()) {
	const sqlite = new Database(databasePath);
	sqlite.pragma('journal_mode = WAL');
	sqlite.pragma('foreign_keys = ON');
	try {
		const db = drizzle(sqlite);
		migrate(db, { migrationsFolder: './drizzle' });
		/** @type {string[]} */
		const created = [];
		/** @type {string[]} */
		const existing = [];
		db.transaction((tx) => {
			for (const email of emails) {
				const found = tx.select({ id: user.id }).from(user).where(eq(user.email, email)).get();
				if (found) {
					existing.push(email);
					continue;
				}
				tx.insert(user)
					.values({
						id: uuidv7(),
						email,
						emailVerified: true,
						createdAt: new Date(now),
						updatedAt: new Date(now)
					})
					.run();
				created.push(email);
			}
		});
		return { created, existing };
	} finally {
		sqlite.close();
	}
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
	const url = process.env.DATABASE_URL;
	if (!url) {
		console.error('DATABASE_URL is not set, and this tool will not guess.');
		process.exit(1);
	}
	const emails = adminEmails(process.env.ADMIN_EMAILS);
	if (emails.length === 0) {
		console.error('ADMIN_EMAILS is empty: there is nobody to create.');
		process.exit(1);
	}
	const { created, existing } = createAdmins(url.replace(/^file:/, ''), emails);
	for (const email of created) console.log('created  %s', email);
	for (const email of existing) console.log('exists   %s (left unchanged)', email);
	console.log('Sign in at /sign-in with a sign-in link, then enrol two-factor to open /admin.');
}
