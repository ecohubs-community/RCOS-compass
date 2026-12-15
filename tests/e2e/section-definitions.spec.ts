import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { proposeOnOpenThread, seed, signIn, visit, type Fixture } from './support.js';

/**
 * A text answers the clauses a steward ticked, and a section holds several.
 * `openspec/changes/definitions-answer-clauses`.
 *
 * "Explicitly Out of Scope" asks three things, §2.2.3 to §2.2.5. Answering one
 * of them used to record all three.
 */
const ARTIFACT = 'scope-declaration';
const SECTION = 'Explicitly Out of Scope';
const SHEET = /^Freeze v\d+ into a decision$/;

async function propose(page: Page, fixture: Fixture, clause: string, text: string) {
	await visit(page, `/c/${fixture.slug}/discussions`);
	await page.getByLabel('Start a discussion').fill(`About ${clause}`);
	await page.getByLabel('Clause (optional)').fill(clause);
	await page.getByRole('button', { name: 'Start' }).click();
	await proposeOnOpenThread(page, text);
}

/** The level every screen is held to, as `a11y.spec.ts` tags it. */
const wcag = (page: Page) =>
	new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);

const answers = (form: Locator) => form.getByRole('group', { name: 'What this text answers' });
const sheet = async (page: Page) => {
	await page.getByRole('button', { name: /^Freeze v\d+$/ }).click();
	const form = page.getByRole('dialog', { name: SHEET });
	await form.getByLabel('Mechanism', { exact: true }).fill('consent');
	return form;
};
const row = (page: Page) => page.locator(`[id="section-${ARTIFACT}.explicitly-out-of-scope"]`);
const recorded = (page: Page, fixture: Fixture) =>
	expect(page).toHaveURL(new RegExp(`/c/${fixture.slug}/d/DEC-`));

test.describe('a section answered clause by clause', () => {
	test('one clause leaves two open, and a second definition answers them', async ({ page }) => {
		test.slow();
		const fixture = await seed(page);
		await signIn(page, fixture.email, fixture.password);

		// --- the first text answers one of three --------------------------------
		await propose(page, fixture, '2.2.3', 'We do not decide about private money.');
		let form = await sheet(page);
		await expect(answers(form).getByRole('checkbox')).toHaveCount(3);
		for (const box of await answers(form).getByRole('checkbox').all()) {
			await expect(box).not.toBeChecked();
		}
		await form.getByRole('button', { name: 'Record decision' }).click();
		await expect(form.getByRole('alert')).toContainText('at least one');

		await answers(form)
			.getByRole('checkbox', { name: /2\.2\.3/ })
			.check();
		await form.getByRole('button', { name: 'Record decision' }).click();
		await recorded(page, fixture);

		await visit(page, `/c/${fixture.slug}/artifacts/${ARTIFACT}`);
		await expect(row(page)).toContainText('1 of 3 required clauses answered');
		await expect(row(page)).toContainText('2.2.4');

		// A text can be published while its section is still partly open.
		await visit(page, `/c/${fixture.slug}/settings/publishing`);
		await expect(
			page.getByRole('listitem').filter({ hasText: 'Scope Declaration' }).filter({
				hasText: '0 of 1 public'
			})
		).toBeVisible();

		// --- and a second one answers the rest ----------------------------------
		await propose(page, fixture, '2.2.4', 'We do not decide about selling vegetables.');
		const thread = new URL(page.url()).pathname;
		form = await sheet(page);
		await expect(form.getByRole('radio', { name: /^Add this as another/ })).toBeChecked();
		// Who answers a clause already is said where it would be ticked.
		await expect(answers(form)).toContainText(`Already answered by: ${SECTION}`);

		// Overwriting starts from what that text answers; adding starts from none.
		await form.getByRole('radio', { name: /^Overwrite/ }).check();
		await expect(answers(form).getByRole('checkbox', { name: /2\.2\.3/ })).toBeChecked();
		await expect(form.getByLabel('Name of the new definition')).toHaveCount(0);
		await form.getByRole('radio', { name: /^Add this as another/ }).check();
		await expect(answers(form).getByRole('checkbox', { name: /2\.2\.3/ })).not.toBeChecked();

		await form.getByLabel('Name of the new definition').fill('Commercial use');
		await answers(form)
			.getByRole('checkbox', { name: /2\.2\.4/ })
			.check();
		await answers(form)
			.getByRole('checkbox', { name: /2\.2\.5/ })
			.check();
		await form.getByRole('button', { name: 'Record decision' }).click();
		await recorded(page, fixture);

		await visit(page, `/c/${fixture.slug}/artifacts/${ARTIFACT}`);
		await expect(row(page)).not.toContainText('required clauses answered');
		await row(page).getByRole('link', { name: 'Commercial use' }).click();

		// The definition says what it is part of, and what else is there.
		await expect(page.getByRole('heading', { level: 1, name: 'Commercial use' })).toBeVisible();
		await expect(page.locator('main')).toContainText(`Section: ${SECTION}`);
		await expect(page.locator('main').getByRole('link', { name: SECTION })).toBeVisible();

		// A change is proposed where this text was adopted, never in a thread whose
		// freeze would ask whether to add another definition.
		await expect(page.getByRole('link', { name: 'Propose change' })).toHaveAttribute(
			'href',
			`${thread}?mode=revise`
		);
	});

	test('a form left open asks again once somebody else has adopted a text', async ({ page }) => {
		test.slow();
		const fixture = await seed(page);
		await signIn(page, fixture.email, fixture.password);
		await propose(page, fixture, '2.2.4', 'We do not decide about selling vegetables.');
		const form = await sheet(page);
		await expect(form.getByRole('radio', { name: /^Add this as another/ })).toHaveCount(0);

		const other = await page.context().newPage();
		await propose(other, fixture, '2.2.3', 'We do not decide about private money.');
		const first = await sheet(other);
		await answers(first)
			.getByRole('checkbox', { name: /2\.2\.3/ })
			.check();
		await first.getByRole('button', { name: 'Record decision' }).click();
		await recorded(other, fixture);

		await answers(form)
			.getByRole('checkbox', { name: /2\.2\.4/ })
			.check();
		await form.getByRole('button', { name: 'Record decision' }).click();
		await expect(form.getByRole('alert')).toContainText('already has a definition');
		await expect(form.getByRole('radio', { name: /^Add this as another/ })).toBeChecked();
	});

	test('a refused form stays on the version it was opened for', async ({ page }) => {
		const fixture = await seed(page);
		await signIn(page, fixture.email, fixture.password);
		await propose(page, fixture, '2.2.3', 'We do not decide about private money.');
		const form = await sheet(page);

		const other = await page.context().newPage();
		await visit(other, `${new URL(page.url()).pathname}?v=1&mode=revise`);
		await other
			.getByLabel('The text a decision would adopt')
			.fill('We decide about private money after all.');
		await other.getByRole('button', { name: /^Save as v/ }).click();
		await expect(other.getByRole('heading', { name: /^Responses to v2/ })).toBeVisible();

		await form.getByLabel(/^Rationale/).fill('Said in the meeting.');
		await form.getByRole('button', { name: 'Record decision' }).click();
		await expect(form.getByRole('alert')).toContainText('at least one');
		await expect(page.getByRole('dialog', { name: /^Freeze v1 / })).toBeVisible();
		await expect(form.getByLabel(/^Rationale/)).toHaveValue('Said in the meeting.');
		await answers(form)
			.getByRole('checkbox', { name: /2\.2\.3/ })
			.check();
		await form.getByRole('button', { name: 'Record decision' }).click();
		await recorded(page, fixture);
		await expect(page.locator('main')).toContainText('We do not decide about private money.');
	});

	test('a form for a proposal somebody else has recorded stays open and says so', async ({
		page
	}) => {
		const fixture = await seed(page);
		await signIn(page, fixture.email, fixture.password);
		await propose(page, fixture, '2.2.3', 'We do not decide about private money.');
		const form = await sheet(page);
		await answers(form)
			.getByRole('checkbox', { name: /2\.2\.3/ })
			.check();

		const other = await page.context().newPage();
		await visit(other, new URL(page.url()).pathname);
		const first = await sheet(other);
		await answers(first)
			.getByRole('checkbox', { name: /2\.2\.3/ })
			.check();
		await first.getByRole('button', { name: 'Record decision' }).click();
		await recorded(other, fixture);

		await form.getByRole('button', { name: 'Record decision' }).click();
		await expect(form.getByRole('alert')).toContainText('already been recorded');
	});

	test('on a phone, without JavaScript, a steward overwrites the text', async ({
		page,
		browser
	}) => {
		test.slow();
		const fixture = await seed(page);
		await signIn(page, fixture.email, fixture.password);
		await propose(page, fixture, '2.2.3', 'We do not decide about private money.');
		const form = await sheet(page);
		await answers(form)
			.getByRole('checkbox', { name: /2\.2\.3/ })
			.check();
		await form.getByRole('button', { name: 'Record decision' }).click();
		await recorded(page, fixture);

		await propose(page, fixture, '2.2.4', 'We decide about neither money nor sales.');
		const thread = new URL(page.url());
		const plain = await browser.newContext({
			javaScriptEnabled: false,
			viewport: { width: 375, height: 740 },
			storageState: await page.context().storageState()
		});
		const phone = await plain.newPage();
		await phone.goto(`${thread.origin}${thread.pathname}?freeze=1`);
		const fields = phone.getByRole('region', { name: SHEET });
		await fields.getByRole('radio', { name: /^Overwrite/ }).check();
		// The ticks cannot follow the choice here, so the form says to make them.
		await expect(fields).toContainText('tick again what it answers today');
		await fields.getByLabel('Mechanism', { exact: true }).fill('consent');
		for (const ref of [/2\.2\.3/, /2\.2\.4/]) {
			await answers(fields).getByRole('checkbox', { name: ref }).check();
		}
		await fields.getByRole('button', { name: 'Record decision' }).click();
		await recorded(phone, fixture);

		await phone.goto(`${thread.origin}/c/${fixture.slug}/artifacts/${ARTIFACT}`);
		await expect(row(phone)).toContainText('2 of 3 required clauses answered');
		await expect(row(phone).getByRole('link', { name: SECTION })).toHaveCount(1);
		await plain.close();
	});

	test('the form and the artifact read well at 375px', async ({ page }) => {
		test.slow();
		await page.setViewportSize({ width: 375, height: 740 });
		const fixture = await seed(page);
		await signIn(page, fixture.email, fixture.password);
		await propose(page, fixture, '2.2.3', 'We do not decide about private money.');
		let form = await sheet(page);
		await answers(form)
			.getByRole('checkbox', { name: /2\.2\.3/ })
			.check();
		await form.getByRole('button', { name: 'Record decision' }).click();
		await recorded(page, fixture);

		const sideways = () =>
			page.evaluate(
				() => document.documentElement.scrollWidth > document.documentElement.clientWidth
			);
		await visit(page, `/c/${fixture.slug}/artifacts/${ARTIFACT}`);
		expect(await sideways()).toBe(false);
		expect((await wcag(page).analyze()).violations).toEqual([]);

		await propose(page, fixture, '2.2.4', 'We do not decide about selling vegetables.');
		form = await sheet(page);
		await expect(form.getByLabel('Name of the new definition')).toBeVisible();
		expect(await sideways()).toBe(false);
		expect((await wcag(page).analyze()).violations).toEqual([]);
	});
});
