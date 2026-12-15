import { expect, test, type Page } from '@playwright/test';
import { seed, signIn, tickEveryClause, visit } from './support.js';

/**
 * The loop that is the product. `docs/06-testing-strategy.md` §7.
 *
 *     see the gap → discuss it → decide it → find it again later
 *
 * Written before any of it existed and marked `fixme` while it could not pass;
 * the `fixme` came off when it did. That is the whole point of having written it
 * first: "nearly done" was a claim anyone could check.
 *
 * Every step goes through the screens a member actually uses. Nothing here calls
 * a service directly, and nothing asserts a database row — if the loop works
 * only when driven from the inside, it does not work.
 */

test.describe('the core loop, on a fresh community', () => {
	test('see the gap, discuss it, decide it, and find it again', async ({ page }) => {
		const { slug, email, password, clauseKey } = await seed(page);
		await signIn(page, email, password);

		// --- see the gap -------------------------------------------------------
		await page.goto(`/c/${slug}`);
		const next = page.getByRole('region', { name: 'Your next 5' });
		await expect(next.getByRole('listitem')).toHaveCount(5);

		// A fresh community has answered nothing. Scoped to the dashboard's own
		// section: the sidebar carries the same figure under the same name, and
		// only above 1024px — reading it unscoped passed on desktop and found
		// nothing on a phone.
		const readinessOf = (p: Page) =>
			p.getByRole('region', { name: 'Readiness' }).getByRole('progressbar', { name: 'Readiness' });
		await expect(readinessOf(page)).toHaveAttribute('aria-valuenow', '0');

		// The questions are plain language, not clause text: no row is a bare ref.
		const firstQuestion = await next.getByRole('heading').first().innerText();
		expect(firstQuestion).not.toMatch(/^\d+(\.\d+)+$/);

		// "Start discussion" starts one, filed against the section the question is
		// — and its first clause, shown as the reference members read, when it
		// owns one. It used to land on the standard browser, which has no form on
		// it — the first step of the loop, pointed at a reference page.
		const topItem = next.getByRole('listitem').first();
		const topQuestion = await topItem.getByRole('heading').innerText();
		await topItem.getByRole('link', { name: 'Start discussion' }).click();
		await expect(page).toHaveURL(/\/discussions\?section=/);
		await expect(page.getByLabel('Start a discussion')).toHaveValue(topQuestion);
		await expect(page.getByLabel('Clause (optional)')).toHaveValue(/^\d+(\.\d+)+$/);

		// --- discuss it --------------------------------------------------------
		await page.goto(`/c/${slug}/standard`);
		const anySection = page.getByRole('listitem').first();
		await expect(anySection).toBeVisible();

		await visit(page, `/c/${slug}/discussions`);
		await page.getByLabel('Start a discussion').fill('Can someone leave at any time?');
		// The clause a definition would answer, taken from the standard by the seed
		// rather than written here — a hardcoded ref would break the first time
		// RCOS renumbers, and for a reason nobody would expect.
		await page.getByLabel('Clause (optional)').fill(clauseKey);
		await page.getByRole('button', { name: 'Start' }).click();

		await expect(
			page.getByRole('heading', { name: 'Can someone leave at any time?' })
		).toBeVisible();

		// Writing the rule itself is a deliberate act, not the reply box: the rail
		// says there is nothing on the table, and offers the editor.
		await expect(page.getByText('No proposal on the table')).toBeVisible();
		await page.getByRole('link', { name: 'Write a proposal' }).click();
		await expect(page.getByRole('button', { name: /^Save as v/ })).toBeVisible();
		await page
			.getByLabel('The text a decision would adopt')
			.fill(
				'A member may leave at any time by telling a steward, and their share is settled within 30 days.'
			);
		await page.getByRole('button', { name: 'Save as v1' }).click();

		// It lands on the rail as the version on the table, and the version button
		// is the rail's navigation.
		await expect(page.getByRole('heading', { name: 'Responses to v1' })).toBeVisible();
		await expect(
			page.getByRole('navigation', { name: 'Proposal versions' }).getByRole('link', { name: 'v1' })
		).toBeVisible();

		// The linter is advice, and it is visible.
		// Named for the version it judged: each version keeps the result that read
		// its own words, so a panel labelled for the definition would be a panel
		// that could not say which text it was about.
		await expect(page.getByRole('heading', { name: 'Linter on v1' })).toBeVisible();

		// --- decide it ---------------------------------------------------------
		await page.getByRole('button', { name: 'Freeze v1' }).click();
		const form = page.getByRole('dialog', { name: 'Freeze v1 into a decision' });

		// A fresh community has no Decision Matrix, and is told so *before* it
		// confirms rather than afterwards.
		await expect(form.getByText(/recorded as\s+Provisional/i)).toBeVisible();

		await form.getByLabel('Mechanism', { exact: true }).fill('consent');
		await form.getByLabel('Number present', { exact: true }).fill('9');
		await form.getByLabel('In favour', { exact: true }).fill('9');
		await form.getByLabel(/^Rationale/).fill('Agreed at the Tuesday meeting.');
		await tickEveryClause(form);
		await form.getByRole('button', { name: 'Record decision' }).click();

		// --- what the freeze produced -------------------------------------------
		await expect(page).toHaveURL(new RegExp(`/c/${slug}/d/DEC-\\d{4}-\\d{3}$`));
		const reference = page.url().split('/').at(-1)!;
		expect(reference).toMatch(/^DEC-\d{4}-\d{3}$/);

		await expect(page.getByText('Provisional')).toBeVisible();
		await expect(
			page.getByText('A member may leave at any time by telling a steward', { exact: false })
		).toBeVisible();

		// Readiness moved. It is a proportion of 171 countable clauses, so one
		// answered section is a small number — but it is not zero, and the bar and
		// the artifact count agree with each other.
		await page.goto(`/c/${slug}`);
		const moved = Number(await readinessOf(page).getAttribute('aria-valuenow'));
		expect(moved).toBeGreaterThan(0);

		// And the layer that moved is the only one that moved: one answered section
		// sits in one artifact, which sits in one layer.
		const layerBars = page.getByRole('progressbar', { name: /^Layer / });
		const percents = await Promise.all(
			(await layerBars.all()).map(async (bar) => Number(await bar.getAttribute('aria-valuenow')))
		);
		expect(percents.length).toBeGreaterThan(0);
		expect(percents.filter((percent) => percent > 0)).toHaveLength(1);

		// --- find it again later -------------------------------------------------
		// The register's reverse lookup: a member remembers the question, not the
		// number.
		await visit(page, `/c/${slug}/decisions`);
		await page.getByLabel('Search decisions by what they say').fill('leave at any time');
		await page.getByRole('button', { name: 'Search' }).click();
		await expect(page.getByRole('link', { name: reference })).toBeVisible();

		// The permalink resolves on its own, quoted out of context.
		await page.goto(`/c/${slug}/d/${reference}`);
		await expect(
			page.getByRole('heading', { name: 'Can someone leave at any time?' })
		).toBeVisible();
	});

	test('the same loop at 375px, including a consent round and the freeze', async ({ page }) => {
		// docs/06 §7: mobile is a supported surface, not a read-only one. The
		// triad becomes toggles below 1024px and that is where it would break.
		await page.setViewportSize({ width: 375, height: 812 });

		const { slug, email, password, clauseKey } = await seed(page);
		await signIn(page, email, password);

		await visit(page, `/c/${slug}/discussions`);
		await page.getByLabel('Start a discussion').fill('What happens when someone stops showing up?');
		await page.getByLabel('Clause (optional)').fill(clauseKey);
		await page.getByRole('button', { name: 'Start' }).click();

		await page.getByRole('link', { name: 'Write a proposal' }).click();
		await expect(page.getByRole('button', { name: /^Save as v/ })).toBeVisible();
		await page
			.getByLabel('The text a decision would adopt')
			.fill(
				'A steward checks in after four weeks of absence, and the assembly decides after eight.'
			);
		await page.getByRole('button', { name: 'Save as v1' }).click();

		// Agreeing takes one press and no steward: the round opens on the first
		// response, on a phone, which is where most of them will be cast.
		const round = page.getByRole('region', { name: 'Responses to v1' });
		await expect(round).toContainText('nobody yet');
		await round.getByRole('button', { name: 'Consent' }).click();
		await expect(round).toContainText('1 of 2');

		await page.getByRole('button', { name: 'Freeze v1' }).click();
		const form = page.getByRole('dialog', { name: 'Freeze v1 into a decision' });

		// The round informs the record and does not write it: the tally arrives
		// pre-filled, shown as what it is, and a person still has to press the
		// button.
		await expect(form.getByLabel('Number present', { exact: true })).toHaveValue('1');
		await expect(form.getByLabel('In favour', { exact: true })).toHaveValue('1');
		await expect(form.locator('dl')).toContainText('consent');

		await tickEveryClause(form);
		await form.getByRole('button', { name: 'Record decision' }).click();

		await expect(page).toHaveURL(new RegExp(`/c/${slug}/d/DEC-`));
	});

	test('a member sees the same loop and cannot record the decision', async ({ page }) => {
		// docs/04 §1: a member may do everything that produces a proposal, and
		// nothing that produces authority.
		const seeded = await seed(page);
		await signIn(page, seeded.member.email, seeded.member.password);

		await visit(page, `/c/${seeded.slug}/discussions`);
		await page.getByLabel('Start a discussion').fill('Should we keep chickens?');
		await page.getByLabel('Clause (optional)').fill(seeded.clauseKey);
		await page.getByRole('button', { name: 'Start' }).click();

		await page.getByRole('link', { name: 'Write a proposal' }).click();
		await expect(page.getByRole('button', { name: /^Save as v/ })).toBeVisible();
		await page.getByLabel('The text a decision would adopt').fill('Chickens are allowed.');
		await page.getByRole('button', { name: 'Save as v1' }).click();
		await expect(page.getByRole('heading', { name: 'Responses to v1' })).toBeVisible();

		// The button is not offered…
		await expect(page.getByRole('button', { name: /^Freeze/ })).toHaveCount(0);

		// …and the action refuses anyway, because a hidden button is not a control.
		// From the pathname: the page now carries `?v=` for the selected version,
		// and `url?v=1?/freeze` is not an action URL at all.
		const here = new URL(page.url());
		const refused = await page.request.post(`${here.origin}${here.pathname}?/freeze`, {
			headers: { origin: here.origin },
			form: {
				idempotencyKey: 'member-tries-anyway',
				title: 'Chickens',
				type: 'operational',
				mechanism: 'consent'
			},
			maxRedirects: 0
		});
		expect(refused.status()).toBe(403);
	});
});
