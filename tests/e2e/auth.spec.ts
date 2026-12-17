import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { fromOwnAddress, seed, signIn, visit } from './support.js';

/**
 * The signed-out surface, against a real production build.
 *
 * These pages are the only ones an anonymous request is ever served, so their
 * behaviour when nothing is in flight matters as much as when something is: a
 * half-finished flow must send someone back to the start rather than render a
 * form that cannot work.
 */
/**
 * A link as the sign-in page mails it, with a token the library does not hold —
 * which is all a used one is. What a real mail carries is checked in
 * `tests/integration/sign-in-link.test.ts`.
 */
async function usedLink(page: Page) {
	await fromOwnAddress(page);
	const fixture = await seed(page);
	const going = `/c/${fixture.slug}/decisions`;
	const query = new URLSearchParams({
		token: 'used-already',
		callbackURL: going,
		errorCallbackURL: `/sign-in?${new URLSearchParams({ redirectTo: going })}`
	});
	return { fixture, used: `/api/auth/magic-link/verify?${query}` };
}

test.describe('sign-in', () => {
	test('renders a labelled form with no accessibility violations', async ({ page }) => {
		await page.goto('/sign-in');

		await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
		// Labels, not placeholders: the field must be findable by its name.
		await expect(page.getByLabel('Email')).toBeVisible();
		await expect(page.getByLabel('Password')).toBeVisible();

		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});

	test('answers a wrong password and an unknown address identically', async ({ page }) => {
		const bodies: string[] = [];
		for (const email of ['nobody@example.org', 'also-nobody@example.org']) {
			await page.goto('/sign-in');
			await expect(async () => {
				await page.getByLabel('Email').fill(email);
				await page.getByLabel('Password').fill('not-the-password-either');
				await page.getByRole('button', { name: 'Sign in' }).click();
				await expect(page.getByRole('alert')).toBeVisible({ timeout: 2_000 });
			}).toPass();
			bodies.push((await page.getByRole('alert').textContent()) ?? '');
		}

		expect(bodies[0]).toBe(bodies[1]);
		expect(bodies[0]).not.toContain('password');
	});
});

test.describe('where signing in lands', () => {
	// Without a destination asked for, a member of one community starts in it
	// rather than on the landing page and its "Request pilot access" button.
	test('a member of one community arrives on its dashboard', async ({ page }) => {
		const fixture = await seed(page);
		await signIn(page, fixture.email, fixture.password);
		await expect(page).toHaveURL(new RegExp(`/c/${fixture.slug}$`));

		// And opening /sign-in again, already signed in, goes to the same place.
		await page.goto('/sign-in');
		await expect(page).toHaveURL(new RegExp(`/c/${fixture.slug}$`));
	});

	test('a destination that was asked for still wins', async ({ page }) => {
		const fixture = await seed(page);
		await visit(page, `/sign-in?redirectTo=/c/${fixture.slug}/decisions`);
		await page.getByLabel('Email').fill(fixture.email);
		await page.getByLabel('Password').fill(fixture.password);
		await page.getByRole('button', { name: 'Sign in' }).click();
		await expect(page).toHaveURL(new RegExp(`/c/${fixture.slug}/decisions$`));
	});
});

test.describe('a sign-in link that no longer works', () => {
	test('comes back to the sign-in page, which says so and offers another', async ({ page }) => {
		const { fixture, used } = await usedLink(page);
		await visit(page, used);

		await expect(page).toHaveURL(/\/sign-in\?/);
		await expect(
			page.getByText('That sign-in link has expired or was already used.')
		).toBeVisible();
		await expect(page.locator('body')).not.toContainText('INVALID_TOKEN');
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);

		await page.getByLabel('Email').fill(fixture.email);
		await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
		await expect(page.getByRole('status')).toContainText(fixture.email);
		await expect(page.getByText('That sign-in link has expired')).toHaveCount(0);
	});

	test('still knows where the person was going', async ({ page }) => {
		const { fixture, used } = await usedLink(page);
		await visit(page, used);
		await page.getByLabel('Email').fill(fixture.email);
		await page.getByLabel('Password').fill(fixture.password);
		await page.getByRole('button', { name: 'Sign in' }).click();
		await expect(page).toHaveURL(new RegExp(`/c/${fixture.slug}/decisions$`));
	});
});

test.describe('too many links that failed, from one connection', () => {
	test('is a page to read, and nobody else is refused', async ({ page, browser }) => {
		const { used } = await usedLink(page);
		for (let i = 0; i < 5; i += 1) await page.goto(used);
		await visit(page, used);

		await expect(page).toHaveURL(/\/sign-in\?busy$/);
		await expect(page.getByText('Your link has not been used up.')).toBeVisible();
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);

		const context = await browser.newContext({ locale: 'de-DE' });
		const elsewhere = await context.newPage();
		await fromOwnAddress(elsewhere);
		await visit(elsewhere, used);
		await expect(
			elsewhere.getByText('Dieser Anmeldelink ist abgelaufen oder wurde schon benutzt.')
		).toBeVisible();
		await context.close();
	});
});

test.describe('an account without an invitation or a join link', () => {
	test('cannot be made through the library’s public sign-up', async ({ request }) => {
		// The invitation page and a community's join link are the only places an
		// account is made. tests/integration/closed-sign-up.test.ts has the
		// magic-link half, and the join link's own spec its door.
		const response = await request.post('/api/auth/sign-up/email', {
			data: {
				email: `stranger-${Date.now()}@example.org`,
				password: 'a-long-enough-password',
				name: 'Stranger'
			}
		});
		expect(response.status()).toBe(404);
	});
});

test.describe('the two-factor challenge', () => {
	test('sends you back to the start when no sign-in is in flight', async ({ page }) => {
		await page.goto('/sign-in/two-factor');
		// Not a form that cannot possibly succeed.
		await expect(page).toHaveURL(/\/sign-in$/);
	});
});

test.describe('the enrolment page', () => {
	test('is nothing to an anonymous visitor, wherever it is mounted', async ({ request }) => {
		// Under a community it is that community's settings, which a stranger may
		// not learn exist; in the console it is the console, which does not
		// announce itself. Both answer as a page that is not there.
		for (const path of ['/c/valle-verde/settings/two-factor', '/admin/settings/two-factor']) {
			const response = await request.get(path, { maxRedirects: 0 });
			expect(response.status(), path).toBe(404);
		}
	});
});

test.describe('signing out', () => {
	test('is not something a link can do', async ({ request }) => {
		// A GET that ends a session can be fired by any image tag on any page.
		const response = await request.get('/sign-out', { maxRedirects: 0 });
		expect(response.status()).toBe(303);
		expect(response.headers()['location']).toBe('/');
	});
});

/**
 * The sign-in screens have no community to take a language from, so they take
 * the browser's — and only they do. `signInLocale` in `resolve-tenant.ts`.
 */
test.describe('signing in, in the browser’s language', () => {
	test('answers a German browser in German, refusal included', async ({ browser }) => {
		const context = await browser.newContext({ locale: 'de-DE' });
		const page = await context.newPage();

		const response = await page.goto('/sign-in');
		expect(response?.headers()['vary']?.toLowerCase()).toContain('accept-language');
		await expect(page.locator('html')).toHaveAttribute('lang', 'de');
		await expect(page.getByRole('heading', { name: 'Anmelden' })).toBeVisible();

		await visit(page, '/sign-in');
		await page.getByLabel('E-Mail').fill('nobody@example.org');
		await page.getByLabel('Passwort').fill('not-the-password-either');
		await page.getByRole('button', { name: 'Anmelden' }).click();
		await expect(page.getByRole('alert')).toHaveText(
			'Diese Angaben passen zu keinem Konto. Prüf sie und versuch es noch einmal.'
		);
		await context.close();
	});

	test('answers a Spanish browser in Spanish, and anything else in English', async ({
		browser
	}) => {
		for (const [locale, heading, lang] of [
			['es-EC', 'Iniciar sesión', 'es'],
			['fr-FR', 'Sign in', 'en']
		] as const) {
			const context = await browser.newContext({ locale });
			const page = await context.newPage();
			await page.goto('/sign-in');
			await expect(page.getByRole('heading', { name: heading }), locale).toBeVisible();
			await expect(page.locator('html')).toHaveAttribute('lang', lang);
			await context.close();
		}
	});

	test('does not change the language of a community', async ({ page, browser }) => {
		const fixture = await seed(page);
		const context = await browser.newContext({ locale: 'de-DE' });
		const german = await context.newPage();

		await visit(german, '/sign-in');
		await german.getByLabel('E-Mail').fill(fixture.email);
		await german.getByLabel('Passwort').fill(fixture.password);
		await german.getByRole('button', { name: 'Anmelden' }).click();
		await expect(german).toHaveURL(/\/(c\/|$)/, { timeout: 15_000 });

		// The community works in English, so it answers in English whoever asks.
		await visit(german, `/c/${fixture.slug}`);
		await expect(german.locator('html')).toHaveAttribute('lang', 'en');
		await expect(german.getByRole('link', { name: 'Dashboard' })).toBeVisible();
		await context.close();
	});
});
