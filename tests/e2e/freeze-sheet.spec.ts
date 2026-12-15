import { expect, test, type Page } from '@playwright/test';
import { seedWithProposal, signIn, tickEveryClause, visit } from './support.js';

/**
 * The freeze opens where it can be read. `openspec/changes/pilot-blockers`,
 * decisions — "The freeze form opens where it can be read".
 *
 * It used to open at the end of the thread column — about 220px of a long form
 * visible at 1280×800 — and its scroll-into-view pointed at an element that was
 * never bound, so pressing "Freeze" looked like nothing happened.
 */
const SHEET = /^Freeze v\d+ into a decision$/;

test.describe('the freeze sheet', () => {
	test('opens, records who was present — including someone who did not answer', async ({
		page
	}) => {
		test.slow();
		const fixture = await seedWithProposal(page);

		await page.getByRole('button', { name: /^Freeze v\d+$/ }).click();
		const sheet = page.getByRole('dialog', { name: SHEET });
		await expect(sheet).toBeVisible();
		await expect(sheet.getByRole('button', { name: 'Record decision' })).toBeInViewport();

		// Every current member is offered; Lena answered nothing and was there.
		const present = sheet.getByRole('group', { name: 'Who was present' });
		await expect(present.getByLabel('Ana Restrepo')).toBeVisible();
		await expect(present.getByLabel('Ana Restrepo')).not.toBeChecked();
		await present.getByLabel('Lena Vogt').check();

		await sheet.getByLabel('Mechanism', { exact: true }).fill('consent');
		await tickEveryClause(sheet);
		await sheet.getByRole('button', { name: 'Record decision' }).click();
		await expect(page).toHaveURL(new RegExp(`/c/${fixture.slug}/d/DEC-`));
		// Nobody answered, so nobody was pre-selected: the one present is Lena.
		await expect(page.locator('main')).toContainText('1 present.');
	});

	test('closes on Escape, records nothing, and gives focus back', async ({ page }) => {
		test.slow();
		await seedWithProposal(page);

		const open = page.getByRole('button', { name: /^Freeze v\d+$/ });
		await open.click();
		await expect(page.getByRole('dialog', { name: SHEET })).toBeVisible();

		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog', { name: SHEET })).toHaveCount(0);
		await expect(open).toBeFocused();
		await expect(page).not.toHaveURL(/\/d\/DEC-/);
	});

	test('on a phone, "Record decision" stays on screen and nothing scrolls sideways', async ({
		page
	}) => {
		test.slow();
		await page.setViewportSize({ width: 375, height: 740 });
		await seedWithProposal(page);

		await page.getByRole('button', { name: /^Freeze v\d+$/ }).click();
		const sheet = page.getByRole('dialog', { name: SHEET });
		const record = sheet.getByRole('button', { name: 'Record decision' });
		await expect(record).toBeInViewport();

		// To the end of the form, and the act is still there.
		await sheet.getByLabel(/^Rationale/).scrollIntoViewIfNeeded();
		await expect(record).toBeInViewport();

		const sideways = await page.evaluate(
			() => document.documentElement.scrollWidth > document.documentElement.clientWidth
		);
		expect(sideways).toBe(false);
	});

	test('?freeze=1 opens the form, and without JavaScript it records the decision', async ({
		page,
		browser
	}) => {
		test.slow();
		const fixture = await seedWithProposal(page);
		const thread = new URL(page.url());
		// A round, so the form has values it would otherwise show as a summary.
		await page
			.getByRole('complementary', { name: 'On the table' })
			.getByRole('button', { name: 'Consent' })
			.click();
		await expect(page.getByRole('complementary', { name: 'On the table' })).toContainText('1 of 2');

		// The same session, in a browser that runs no script at all.
		const plain = await browser.newContext({
			javaScriptEnabled: false,
			storageState: await page.context().storageState()
		});
		const noScript = await plain.newPage();
		await noScript.goto(`${thread.origin}${thread.pathname}?freeze=1`);

		const form = noScript.getByRole('region', { name: SHEET });
		await expect(form).toBeVisible();

		// Edit needs a script, so without one every field is already a field.
		await expect(form.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
		await expect(form.getByLabel('Mechanism', { exact: true })).toBeVisible();
		await expect(form.getByLabel('Mechanism', { exact: true })).toHaveValue('consent');

		await form.getByLabel('Mechanism', { exact: true }).fill('consent, in the room');
		await tickEveryClause(form);
		await form.getByRole('button', { name: 'Record decision' }).click();
		await expect(noScript).toHaveURL(new RegExp(`/c/${fixture.slug}/d/DEC-`));
		await expect(noScript.locator('main')).toContainText('consent, in the room');
		await plain.close();
	});

	test('a member is offered no freeze, even with ?freeze=1', async ({ page, browser }) => {
		test.slow();
		const fixture = await seedWithProposal(page);
		const thread = new URL(page.url());

		const theirs = await browser.newContext();
		const member = await theirs.newPage();
		await signIn(member, fixture.member.email, fixture.member.password);
		await visit(member, `${thread.pathname}?freeze=1`);

		await expect(member.getByRole('button', { name: /^Freeze v\d+$/ })).toHaveCount(0);
		await expect(member.getByRole('dialog', { name: SHEET })).toHaveCount(0);
		await expect(member.getByRole('region', { name: SHEET })).toHaveCount(0);
		await theirs.close();
	});
});

/**
 * What the app already knows, shown as text with Edit to change it.
 * `openspec/changes/discussion-panel-and-freeze-summary` D5.
 */
test.describe('the freeze summary', () => {
	/** Signed in as the steward, with Ana's own consent on v1: a round with a tally. */
	async function withARound(page: Page) {
		const fixture = await seedWithProposal(page);
		const rail = page.getByRole('complementary', { name: 'On the table' });
		await rail.getByRole('button', { name: 'Consent' }).click();
		await expect(rail).toContainText('1 of 2');
		await page.getByRole('button', { name: /^Freeze v\d+$/ }).click();
		const sheet = page.getByRole('dialog', { name: SHEET });
		await expect(sheet).toBeVisible();
		return { fixture, sheet };
	}

	test('shows the known values as text, and records them as shown', async ({ page }) => {
		test.slow();
		const { fixture, sheet } = await withARound(page);

		const known = sheet.locator('dl');
		await expect(known).toContainText('Can someone leave at any time?');
		await expect(known).toContainText('consent');
		await expect(known).toContainText('1 of 2 members: Ana Restrepo');
		await expect(known).toContainText('Named outside the community: nobody');
		// The inputs are there, carrying the values, and not on screen.
		await expect(sheet.getByLabel('Mechanism', { exact: true })).toBeHidden();
		await expect(sheet.getByLabel('Number present', { exact: true })).toHaveValue('1');
		// Nothing anybody could know in advance stays a field.
		await expect(sheet.getByLabel(/^Rationale/)).toBeVisible();

		await tickEveryClause(sheet);
		await sheet.getByRole('button', { name: 'Record decision' }).click();
		await expect(page).toHaveURL(new RegExp(`/c/${fixture.slug}/d/DEC-`));
		const record = page.locator('main');
		await expect(record).toContainText('consent');
		await expect(record).toContainText('1 of 1 present');
		await expect(record).toContainText('1 present.');
	});

	test('Edit shows every field, and what is entered there is recorded', async ({ page }) => {
		test.slow();
		const { fixture, sheet } = await withARound(page);

		await sheet.getByRole('button', { name: 'Edit', exact: true }).click();
		await expect(sheet.locator('dl')).toHaveCount(0);
		await expect(sheet.getByLabel('Title', { exact: true })).toBeFocused();
		await expect(sheet.getByLabel('Mechanism', { exact: true })).toHaveValue('consent');

		await sheet.getByLabel('Mechanism', { exact: true }).fill('majority vote');
		await sheet.getByLabel('Number present', { exact: true }).fill('5');
		await sheet.getByLabel('In favour', { exact: true }).fill('4');
		const present = sheet.getByRole('group', { name: 'Who was present' });
		await present.getByLabel('Lena Vogt').check();
		await tickEveryClause(sheet);
		await sheet.getByRole('button', { name: 'Record decision' }).click();

		await expect(page).toHaveURL(new RegExp(`/c/${fixture.slug}/d/DEC-`));
		const record = page.locator('main');
		await expect(record).toContainText('majority vote');
		await expect(record).toContainText('4 of 5 present');
		await expect(record).toContainText('2 present.');
	});

	test('with nothing known about the mechanism, the fields are open', async ({ page }) => {
		test.slow();
		await seedWithProposal(page);
		await page.getByRole('button', { name: /^Freeze v\d+$/ }).click();
		const sheet = page.getByRole('dialog', { name: SHEET });

		await expect(sheet.getByLabel('Mechanism', { exact: true })).toBeVisible();
		await expect(sheet.getByLabel('Mechanism', { exact: true })).toHaveValue('');
		await expect(sheet.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
	});

	test('says what being named outside the community means', async ({ page }) => {
		test.slow();
		const { sheet } = await withARound(page);

		await sheet.getByRole('button', { name: 'What is Who was present?' }).click();
		// The popover's second sentence: what the box is for.
		const tip = page.getByText(/publishing setting allows names/);
		await expect(tip).toBeVisible();
		await expect(tip).toContainText('not who');
		await expect(tip).toContainText('Nobody can agree for someone else');
	});
});
