import { expect, test } from '@playwright/test';
import { seed, signIn, visit } from './support.js';

/**
 * The community shell on a narrow screen.
 *
 * Below 1024px the sidebar is a strip across the top. It used to stack the
 * community, the nav, the reader's name, a breadcrumb, the search field and the
 * New discussion button — about 270px at 375 wide before the page began. Now it
 * is two rows: the community with search, the bell, New discussion and the
 * account menu; then the nav, scrolled to the page you are on.
 */
test.describe('the shell header below 1024px', () => {
	test.beforeEach(({ page }) => {
		test.skip((page.viewportSize()?.width ?? 0) >= 1024, 'wide screens keep the top bar');
	});

	test('is two rows, every control a 44px target', async ({ page }) => {
		const fixture = await seed(page);
		await signIn(page, fixture.email, fixture.password);
		await visit(page, `/c/${fixture.slug}`);

		const header = page.locator('aside');
		const height = (await header.boundingBox())?.height ?? Infinity;
		expect(height).toBeLessThanOrEqual(120);

		for (const name of [
			'Search',
			'Notifications, none unread',
			'New discussion',
			'Account options'
		]) {
			const control = header.getByRole(
				name === 'Search' || name === 'New discussion' ? 'link' : 'button',
				{
					name
				}
			);
			await expect(control).toBeVisible();
			const box = await control.boundingBox();
			expect(box?.height, name).toBeGreaterThanOrEqual(44);
			expect(box?.width, name).toBeGreaterThanOrEqual(44);
		}

		// Nothing pushes the page sideways.
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(overflow).toBe(0);
	});

	test('search and New discussion go where the top bar sent them', async ({ page }) => {
		const fixture = await seed(page);
		await signIn(page, fixture.email, fixture.password);
		await visit(page, `/c/${fixture.slug}`);

		await page.locator('aside').getByRole('link', { name: 'Search' }).click();
		await expect(page).toHaveURL(new RegExp(`/c/${fixture.slug}/search`));
		await expect(page.locator('main').getByRole('searchbox')).toBeVisible();

		await page.locator('aside').getByRole('link', { name: 'New discussion' }).click();
		await expect(page).toHaveURL(new RegExp(`/c/${fixture.slug}/discussions$`));
	});

	test('scrolls the nav strip to the page you are on', async ({ page }) => {
		const fixture = await seed(page);
		await signIn(page, fixture.email, fixture.password);
		await visit(page, `/c/${fixture.slug}/members`);

		const nav = page.getByRole('navigation', { name: 'Community' });
		const current = nav.getByRole('link', { name: 'Members' });
		await expect(current).toHaveAttribute('aria-current', 'page');
		await expect(current).toBeInViewport({ ratio: 1 });
	});
});
