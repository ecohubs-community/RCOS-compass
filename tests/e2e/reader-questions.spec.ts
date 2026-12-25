import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeOnOpenThread, seed, seedWithProposal, signIn, visit } from './support.js';

/**
 * `openspec/changes/reader-questions`.
 *
 * RCOS answers what readers ask about a clause, some of it with examples that
 * meet the rule and examples that do not. Compass shows that beside the clause:
 * closed at first, and never as part of the clause or as a recommendation.
 */

const OBLIGATIONS = /What does the community expect of each member/;
/** Cites §4.5.1 and §4.5.2, and RCOS has no question about either. */
const PROPOSALS = /How does someone put a proposal in front of us/;
const CONTROL = 'Questions about these clauses';

/** Start the thread for a Path question and open the RCOS text from a clause. */
async function openSheet(page: Page, question: RegExp, ref: string): Promise<Locator> {
	const { slug, email, password } = await seed(page);
	await signIn(page, email, password);
	await visit(page, `/c/${slug}/path?all=1`);
	await page
		.getByRole('list', { name: 'What to decide next' })
		.getByRole('listitem')
		.filter({ hasText: question })
		.getByRole('link', { name: 'Start discussion' })
		.click();
	await expect(page.getByLabel('Start a discussion')).toHaveValue(question);
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page).toHaveURL(new RegExp(`/c/${slug}/discussions/[^/?]+`));
	await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
	await page.getByRole('link', { name: `§${ref}` }).click();
	const sheet = page.getByRole('dialog', { name: 'The RCOS requirement' });
	await expect(sheet).toBeVisible();
	return sheet;
}

const violations = async (page: Page) =>
	(await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze())
		.violations;

test.describe('questions about the clauses', () => {
	test('open in a discussion’s sheet, with good and bad examples told apart in words', async ({
		page
	}) => {
		const sheet = await openSheet(page, OBLIGATIONS, '3.4.5');
		const control = sheet.locator('summary', { hasText: CONTROL });
		const entry = sheet.locator('details li', {
			has: page.getByText('Can we ask members to "help wherever needed"?', { exact: true })
		});

		// Closed until asked for: the clause text comes first.
		await expect(entry).toBeHidden();
		expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
		await control.focus();
		await page.keyboard.press('Enter');

		await expect(entry).toContainText('§3.4.5');
		await expect(entry).toContainText('Not as an obligation.');
		await expect(sheet.getByText(/not part of the clauses, and not recommendations/)).toBeVisible();
		await expect(entry.getByText('Meets the rule', { exact: true })).toBeVisible();
		await expect(entry.getByText('Does not, and why', { exact: true })).toBeVisible();
		await expect(entry.getByRole('list')).toHaveCount(2);
		await expect(entry.getByText(/Nobody can tell when they have done enough/)).toBeVisible();

		const sideways = await sheet.evaluate((el) => el.scrollWidth > el.clientWidth);
		expect(sideways).toBe(false);
		expect(await violations(page)).toEqual([]);
	});

	test('are not offered where RCOS has none', async ({ page }) => {
		const sheet = await openSheet(page, PROPOSALS, '4.5.1');
		await expect(sheet.locator('blockquote').first()).toBeVisible();
		await expect(sheet.getByText(CONTROL)).toHaveCount(0);
	});

	test('are on the definition page too, and open without JavaScript', async ({ page, browser }) => {
		test.slow();
		const fixture = await seedWithProposal(page);
		await freezeOnOpenThread(page, 'consent');
		await expect(page).toHaveURL(/\/d\/DEC-\d{4}-\d{3}$/);
		await visit(page, `/c/${fixture.slug}/standard`);
		await page.getByRole('link', { name: 'Primary Purpose', exact: true }).click();
		await expect(page.getByRole('heading', { level: 1, name: 'Primary Purpose' })).toBeVisible();

		const panel = page.locator('#panel-requirement');
		// Below 1024px the triad is one panel at a time.
		if (!(await panel.isVisible())) {
			await page.getByRole('button', { name: 'The requirement', exact: true }).click();
		}
		const question = 'Can our purpose be a project, like building a house?';
		await panel.getByText(CONTROL).click();
		await expect(panel.getByText(question)).toBeVisible();
		// A question without examples has no empty lists.
		await expect(panel.getByText('Meets the rule')).toHaveCount(0);
		expect(await violations(page)).toEqual([]);

		const plain = await browser.newContext({
			javaScriptEnabled: false,
			viewport: { width: 1280, height: 800 },
			storageState: await page.context().storageState()
		});
		const noJs = await plain.newPage();
		await noJs.goto(page.url());
		await expect(noJs.getByText(question)).toBeHidden();
		await noJs.getByText(CONTROL).click();
		await expect(noJs.getByText(question)).toBeVisible();
		await plain.close();
	});
});
