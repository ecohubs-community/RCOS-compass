import { expect, test, type Page } from '@playwright/test';
import { seed, seedWithProposal, signIn, tickEveryClause, visit } from './support.js';

/**
 * The rail, and the thing it exists to make true: a response belongs to one
 * version of a proposal, and everything on screen beside it belongs to that
 * same version.
 *
 * Driven through the screens rather than the services, because the failure this
 * guards against is a *rendering* one — five people consent, somebody revises
 * the wording, and the five consents stay on screen as if they were consents to
 * the new words. A service test cannot see that; a reader can.
 */

/** Revise the version on the table, and say what changed. */
async function revise(page: Page, text: string, note?: string) {
	// The composer's mode is a navigation, so wait for the editor itself before
	// typing — not for a URL. A client-side navigation fires no `load` event, so
	// `waitForURL` can hang on the very transition it is meant to wait for.
	await page.getByRole('link', { name: 'Revise the proposal' }).click();
	// Generous, because this is a client-side navigation under a loaded worker
	// and the default 5s loses roughly one run in ninety — a flake that reads as
	// "the composer is missing" and is really "the router had not arrived yet".
	await expect(page.getByRole('button', { name: /^Save as v/ })).toBeVisible({ timeout: 15_000 });
	await page.getByLabel('The text a decision would adopt').fill(text);
	if (note) await page.getByLabel('What changed').fill(note);
	await page.getByRole('button', { name: /^Save as v/ }).click();
}

const rail = (page: Page) => page.getByRole('complementary', { name: 'On the table' });
/** The version buttons, which are the rail's navigation. */
const versions = (page: Page) => page.getByRole('navigation', { name: 'Proposal versions' });

test.describe('one version at a time', () => {
	test('selecting a version takes its text, its responses and its linter with it', async ({
		page
	}) => {
		await seedWithProposal(page);

		// v1 is agreed by the steward, then the text changes.
		await rail(page).getByRole('button', { name: 'Consent' }).click();
		await expect(rail(page)).toContainText('1 of 2');

		await revise(
			page,
			'A member may leave, and their share is settled in three months.',
			'a settlement window'
		);
		await expect(rail(page).getByRole('heading', { name: 'Responses to v2' })).toBeVisible();

		// v2 starts from nothing. The agreement was to v1's words.
		await expect(rail(page)).toContainText('nobody yet');
		await expect(rail(page)).toContainText('v1 held 1 consent — not carried, the text changed.');

		// Selecting v1 brings back v1's text and v1's count, together.
		await versions(page).getByRole('link', { name: 'v1' }).click();
		await expect(rail(page).getByRole('heading', { name: 'Responses to v1' })).toBeVisible();
		await expect(rail(page)).toContainText('1 of 2');
		await expect(rail(page)).toContainText('A member may leave at any time.');
		// …and says plainly that it is not the text on the table any more.
		await expect(rail(page)).toContainText('v2 is the later version');
	});

	test('a version is linkable, and an unknown one falls back rather than erroring', async ({
		page
	}) => {
		const fixture = await seedWithProposal(page);
		await revise(page, 'A second version.');

		const url = page.url().split('?')[0]!;

		await visit(page, `${url}?v=1`);
		await expect(rail(page).getByRole('heading', { name: 'Responses to v1' })).toBeVisible();

		// A stale link is a stale link, not an error page.
		await visit(page, `${url}?v=99`);
		await expect(rail(page).getByRole('heading', { name: 'Responses to v2' })).toBeVisible();

		await visit(page, url);
		await expect(rail(page).getByRole('heading', { name: 'Responses to v2' })).toBeVisible();
		expect(fixture.slug).toBeTruthy();
	});

	test('a thread with no proposal offers writing one instead of a second text box', async ({
		page
	}) => {
		const fixture = await seed(page);
		await signIn(page, fixture.email, fixture.password);

		await visit(page, `/c/${fixture.slug}/discussions`);
		await page.getByLabel('Start a discussion').fill('What do we hold in common?');
		await page.getByRole('button', { name: 'Start' }).click();

		await expect(rail(page)).toContainText('No proposal on the table');
		await expect(rail(page)).toContainText('nothing yet');
		// The reply box is a reply box. It never doubles as the proposal editor.
		await expect(rail(page).getByRole('heading', { name: /^Responses to/ })).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Write a proposal' })).toBeVisible();
	});
});

test.describe('the votes on a version, read together', () => {
	test('gathers every response into one block the counts point at', async ({ page }) => {
		await seedWithProposal(page);

		await rail(page)
			.getByPlaceholder('Add a reason — optional on all three…')
			.fill('It names who settles.');
		await rail(page).getByRole('button', { name: 'Consent' }).click();

		// The reason is a thing somebody said, so it reads in the thread — inside
		// the card of the version it answered, not as one more reply.
		const conversation = page.getByRole('region', { name: 'The discussion' });
		const card = conversation.locator('#votes-v1');
		await expect(card.locator('header')).toContainText('v1 Proposal');
		// The text is never behind a click.
		await expect(card.getByText('A member may leave at any time.')).toBeVisible();

		// Responses, closed: the counts and the denominator in two lines.
		const vote = card.locator('#vote-v1');
		await expect(vote.locator('summary')).toContainText('1 of 2 answered');
		await expect(vote.locator('summary')).toContainText('1 consent');
		await vote.locator('summary').click();
		await expect(vote.getByText('consent means', { exact: false })).toBeVisible();

		// Who & why, closed: the names. Open: the reasons, with their times.
		const why = card.locator('#why-v1');
		await expect(why.locator('summary')).toContainText('Consent');
		await expect(why.getByText('It names who settles.')).toBeHidden();
		await why.locator('summary').click();
		await expect(why.getByText('It names who settles.')).toBeVisible();
		await expect(
			conversation.locator(':scope > ol > li').filter({ hasText: 'It names who settles.' })
		).toHaveCount(1);
	});

	test('opens and reads with JavaScript disabled', async ({ browser }) => {
		// `<details>` rather than a component, so the block is not a thing that
		// only works once a bundle has arrived.
		const context = await browser.newContext({ javaScriptEnabled: false });
		const page = await context.newPage();

		const fixture = await seed(page);
		await page.goto('/sign-in');
		await page.getByLabel('Email').fill(fixture.email);
		await page.getByLabel('Password').fill(fixture.password);
		await page.getByRole('button', { name: 'Sign in' }).click();

		await page.goto(`/c/${fixture.slug}/discussions`);
		await page.getByLabel('Start a discussion').fill('Does this work without scripts?');
		await page.getByRole('button', { name: 'Start' }).click();

		// The composer's mode is in the URL, so switching to the proposal editor is
		// a link — the whole point of this test.
		await page.getByRole('link', { name: 'Revise the proposal' }).click();
		await page.getByLabel('The text a decision would adopt').fill('It does.');
		await page.getByRole('button', { name: /^Save as v/ }).click();
		await rail(page).getByRole('button', { name: 'Consent', exact: true }).click();

		// A `<details>` opens and closes in the browser, not in the framework.
		const why = page.locator('#why-v1');
		const rows = why.locator('ol');
		await expect(why.locator('summary')).toContainText('Consent');
		await expect(rows).toBeHidden();
		await why.locator('summary').click();
		await expect(rows).toContainText('no reason given');
		await why.locator('summary').click();
		await expect(rows).toBeHidden();

		await context.close();
	});
});

test.describe('freezing the version a community actually agreed on', () => {
	test('records an earlier version while a later one is on the table', async ({ page }) => {
		const fixture = await seedWithProposal(page);

		await rail(page).getByRole('button', { name: 'Consent' }).click();
		// The answer lands before the next act: the block of answers opens above
		// the composer when it does, and a click mid-update is a click lost.
		await expect(rail(page)).toContainText('1 of 2');
		await revise(page, 'A version that draws objections.', 'tightened the window');
		// v2 has landed before anything else is clicked. Without this the click on
		// v1 raced the save's own redirect, which then arrived and put v2 back.
		await expect(rail(page).getByRole('heading', { name: 'Responses to v2' })).toBeVisible();

		// The steward goes back to the version the community agreed to.
		await versions(page).getByRole('link', { name: 'v1' }).click();
		await expect(rail(page).getByRole('heading', { name: 'Responses to v1' })).toBeVisible();
		await page.getByRole('button', { name: 'Freeze v1' }).click();

		const form = page.getByRole('dialog', { name: 'Freeze v1 into a decision' });
		// Said before the form is submitted: this is not the newest text.
		await expect(form).toContainText('v2 is the later version');
		await expect(form).toContainText('v1 of 2');

		// v1 has a round, so its mechanism is already known and shown as text.
		await expect(form.locator('dl')).toContainText('consent');
		await tickEveryClause(form);
		await form.getByRole('button', { name: 'Record decision' }).click();

		await expect(page).toHaveURL(new RegExp(`/c/${fixture.slug}/d/DEC-`));
		await expect(page.getByText('A member may leave at any time.')).toBeVisible();
	});

	test('marks the frozen version, and leaves the later one freezable', async ({ page }) => {
		const fixture = await seedWithProposal(page);
		const thread = page.url().split('?')[0]!;

		await revise(page, 'The later text.', 'reworded');
		await visit(page, `${thread}?v=1`);
		await page.getByRole('button', { name: 'Freeze v1' }).click();
		const form = page.getByRole('dialog', { name: 'Freeze v1 into a decision' });
		await form.getByLabel('Mechanism', { exact: true }).fill('consent');
		await tickEveryClause(form);
		await form.getByRole('button', { name: 'Record decision' }).click();
		await expect(page).toHaveURL(new RegExp(`/c/${fixture.slug}/d/DEC-`));

		// Back in the thread: v1 says it was recorded, and the argument continues.
		await visit(page, thread);
		await expect(page.getByText('The discussion is still open.')).toBeVisible();
		await expect(versions(page).getByRole('link', { name: /^v1/ })).toHaveAttribute(
			'title',
			/in force/
		);

		// v2 is still on the table and can still be recorded.
		await expect(page.getByRole('button', { name: 'Freeze v2' })).toBeVisible();
	});
});

test.describe('each kind of post reads as what it is', () => {
	test('tells a reply from a proposal, a revision, an objection and a moved question', async ({
		page,
		browser
	}) => {
		// Slow by weight, not by a stall: a proposal seeded through the screens, a
		// second member in a second browser context, and five navigations — 10–16 s
		// alone. Traced under a full run's load (2026-09-25), no step of the app
		// hung; the time went to the seed request, the browser and context
		// fixtures and hydration, all starved together, and ran past 30 s.
		test.slow();
		// Every one of these used to render as a name, a time and a paragraph —
		// an objection and "I agree" looked like two more replies, and a steward
		// moving the question looked like somebody's opinion about it.
		const fixture = await seedWithProposal(page);
		const thread = page.url().split('?')[0]!;
		const conversation = page.getByRole('region', { name: 'The discussion' });
		// The thread's own entries, not the rows inside the votes block.
		const entry = (text: string) =>
			conversation.locator(':scope > ol > li').filter({ hasText: text });

		await page.getByLabel('Reply to the thread').fill('Could it say who settles?');
		await page.getByRole('button', { name: 'Send' }).click();
		await expect(entry('Could it say who settles?')).toBeVisible();

		const theirs = await browser.newContext();
		const them = await theirs.newPage();
		await signIn(them, fixture.member.email, fixture.member.password);
		await visit(them, thread);
		await rail(them)
			.getByPlaceholder('Add a reason — optional on all three…')
			.fill('Nothing about money.');
		await rail(them).getByRole('button', { name: 'Object' }).click();
		await expect(rail(them)).toContainText('1 of 2');
		await theirs.close();

		await visit(page, thread);
		await revise(page, 'A member may leave; their share is settled in three months.', 'a window');
		await expect(rail(page).getByRole('heading', { name: 'Responses to v2' })).toBeVisible();
		await visit(page, `${thread}?v=1`);
		await rail(page).getByRole('button', { name: 'Put v1 back on the table' }).click();
		// The move has landed when the button to make it is gone. The heading
		// alone proved nothing: `?v=1` shows "Responses to v1" before the move too.
		await expect(rail(page).getByRole('button', { name: 'Put v1 back on the table' })).toBeHidden();
		await expect(rail(page).getByRole('heading', { name: 'Responses to v1' })).toBeVisible();

		// The reply is a person talking, and says nothing about a vote.
		await expect(entry('Could it say who settles?')).not.toContainText(/objected|consented/);
		// Each version is a card of its own, with its text and what changed.
		await expect(conversation.locator('#votes-v1')).toContainText(
			'A member may leave at any time.'
		);
		const v2 = conversation.locator('#votes-v2');
		await expect(v2.locator('header')).toContainText('v2 Proposal');
		await expect(v2).toContainText('a window');
		// Collapsed, so read from the markup rather than the accessibility tree.
		await expect(v2.locator('a', { hasText: 'see the change' })).toHaveCount(1);
		// The version on the table is the one that says so.
		await expect(conversation.locator('#votes-v1 > header')).toContainText('on the table');
		await expect(v2.locator('header')).not.toContainText('on the table');
		// The objection sits with the answers to v1, says it is one, and says it
		// is still open — in the card's header too, so no closed section hides it.
		const v1Answers = conversation.locator('#votes-v1');
		await expect(v1Answers).toContainText('Nothing about money.');
		await expect(v1Answers).toContainText('Objection');
		await expect(v1Answers.locator('header')).toContainText('1 open objection');
		await expect(entry('Nothing about money.')).toHaveCount(1);
		// And moving the question is recorded as something that happened to it.
		await expect(entry('Put v1 back on the table, from v2.')).not.toContainText('objected');
	});
});

test.describe('a reply answers something in place', () => {
	test('to a message, filed under it, and to an objection from the panel', async ({
		page,
		browser
	}) => {
		// Slow by weight, like the one above, and traced the same way.
		test.slow();
		const fixture = await seedWithProposal(page);
		const thread = page.url().split('?')[0]!;
		const conversation = page.getByRole('region', { name: 'The discussion' });

		await page.getByLabel('Reply to the thread').fill('Who settles?');
		await page.getByRole('button', { name: 'Send' }).click();
		const asked = conversation.locator(':scope > ol > li').filter({ hasText: 'Who settles?' });
		await expect(asked).toBeVisible();

		// "Reply" names who the box now answers, before anything is sent.
		await asked.getByRole('link', { name: 'Reply' }).click();
		await expect(page.getByText('Replying to')).toBeVisible();
		await page.getByLabel(/^Reply to /).fill('A named settler.');
		await page.getByRole('button', { name: 'Send' }).click();

		// Under the message it answers, not as one more post in the list.
		await expect(asked).toContainText('A named settler.');
		await expect(
			conversation.locator(':scope > ol > li').filter({ hasText: 'A named settler.' })
		).toHaveCount(1);
		await expect(page.getByText('Replying to')).toHaveCount(0);
		await expect(page.getByLabel('Reply to the thread')).toHaveValue('');

		// A member objects; the steward answers from the objection itself.
		const theirs = await browser.newContext();
		const them = await theirs.newPage();
		await signIn(them, fixture.member.email, fixture.member.password);
		await visit(them, thread);
		await rail(them)
			.getByPlaceholder('Add a reason — optional on all three…')
			.fill('Nothing about money.');
		await rail(them).getByRole('button', { name: 'Object' }).click();
		await expect(rail(them)).toContainText('1 of 2');
		await theirs.close();

		await visit(page, thread);
		const objection = rail(page).locator('article').filter({ hasText: 'Nothing about money.' });
		await expect(objection).toContainText('open · 0 replies');
		await objection.getByRole('link', { name: 'Reply' }).click();
		// "Reply" is a navigation to `?replyTo=`. Until it lands, the one box is
		// still "Reply to the thread" — which `/^Reply to /` matches too — and the
		// answer is posted to the thread instead of under the objection.
		await expect(page.getByText('Replying to')).toBeVisible();
		await page.getByLabel(/^Reply to /).fill('Would six weeks do?');
		await page.getByRole('button', { name: 'Send' }).click();

		// Filed under the objection, in the card's Who & why — opened to show it.
		const why = conversation.locator('#why-v1');
		await expect(why.getByText('Would six weeks do?')).toBeVisible();
		await expect(
			rail(page).locator('article').filter({ hasText: 'Nothing about money.' })
		).toContainText('open · 1 reply');
	});
});

test.describe('a member’s own messages', () => {
	test('can be edited, and deleted so others see only that it was', async ({ page, browser }) => {
		const fixture = await seedWithProposal(page);
		const thread = page.url().split('?')[0]!;
		const conversation = page.getByRole('region', { name: 'The discussion' });

		await page.getByLabel('Reply to the thread').fill('Leave whenever you like.');
		await page.getByRole('button', { name: 'Send' }).click();
		const mine = conversation.locator(':scope > ol > li').filter({ hasText: 'Leave whenever' });
		await expect(mine).toBeVisible();
		// Sent, so the box is empty again.
		await expect(page.getByLabel('Reply to the thread')).toHaveValue('');

		// Edited in place, and marked as edited.
		await mine.getByRole('link', { name: 'Edit' }).click();
		await expect(page.getByLabel('Edit your message')).toHaveValue('Leave whenever you like.');
		await page
			.getByLabel('Edit your message')
			.fill('Leave whenever you like, with a week’s notice.');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(mine).toContainText('with a week’s notice');
		await expect(mine).toContainText('edited');

		// Deleted: the author still sees the words, struck through, and can undo.
		await mine.getByRole('button', { name: 'Delete' }).click();
		await expect(mine).toContainText('You deleted this');
		await expect(mine.getByRole('button', { name: 'Restore' })).toBeVisible();

		// Everybody else sees that it was there, and never its words.
		const theirs = await browser.newContext();
		const them = await theirs.newPage();
		await signIn(them, fixture.member.email, fixture.member.password);
		await visit(them, thread);
		const seen = them
			.getByRole('region', { name: 'The discussion' })
			.locator(':scope > ol > li')
			.filter({ hasText: 'Message has been deleted.' });
		await expect(seen).toBeVisible();
		await expect(seen).not.toContainText('notice');
		// Nor may they change somebody else's message.
		await expect(seen.getByRole('link', { name: 'Edit' })).toHaveCount(0);
		await theirs.close();

		await mine.getByRole('button', { name: 'Restore' }).click();
		await expect(mine).not.toContainText('You deleted this');
		await expect(mine.getByRole('link', { name: 'Edit' })).toBeVisible();
	});
});

test.describe('a meeting, written up', () => {
	test('reads as a meeting, with the proposal and its answers when it produced one', async ({
		page
	}) => {
		await seedWithProposal(page);
		const conversation = page.getByRole('region', { name: 'The discussion' });
		const meeting = async (summary: string, proposal?: string) => {
			await page.getByRole('link', { name: 'Write up a meeting' }).click();
			await expect(page.getByLabel('What happened')).toBeVisible({ timeout: 15_000 });
			await page.getByLabel('What happened').fill(summary);
			if (proposal) await page.getByLabel('The proposal it produced').fill(proposal);
			await page.getByRole('button', { name: 'Record the meeting' }).click();
		};

		// A meeting that reached no text is still recorded, and says so.
		await meeting('We talked it through; nobody was ready to write it down.');
		const alone = conversation.locator(':scope > ol > li').filter({ hasText: 'nobody was ready' });
		await expect(alone).toContainText('No proposal came out of this meeting.');
		await expect(alone).toContainText('written up by');
		await expect(conversation.locator('#votes-v2')).toHaveCount(0);

		// One that produced a version is one card: the meeting, then the text.
		await meeting('We agreed on six weeks in the room.', 'A share is paid out within six weeks.');
		const v2 = conversation.locator('#votes-v2');
		await expect(v2.locator('header')).toContainText('from a meeting');
		await expect(v2).toContainText('We agreed on six weeks in the room.');
		await expect(v2).toContainText('A share is paid out within six weeks.');
		await expect(
			conversation.locator(':scope > ol > li').filter({ hasText: 'We agreed on six weeks' })
		).toHaveCount(1);
	});
});

test.describe('a question the community can move', () => {
	test('finishes a round on v1 after v2 was written, and freezes v1 on the full tally', async ({
		page,
		browser
	}) => {
		// The journey this exists for. Ana consents to v1, somebody writes v2, and
		// without moving the question Lena could never answer v1 at all — leaving
		// a steward to record 1 of 2 or abandon a text everybody was agreeing to.
		const fixture = await seedWithProposal(page);
		const thread = page.url().split('?')[0]!;

		await rail(page).getByRole('button', { name: 'Consent' }).click();
		await expect(rail(page)).toContainText('1 of 2');
		await revise(page, 'A version that went too far.', 'widened it');

		// v2 is the question, so v1 says so and offers no response buttons.
		await visit(page, `${thread}?v=1`);
		await expect(rail(page)).toContainText('v2 is the version on the table');

		await rail(page)
			.getByPlaceholder('Why — optional, and it goes in the thread…')
			.fill('v2 widened it too far');
		await rail(page).getByRole('button', { name: 'Put v1 back on the table' }).click();

		// Back on v1, which now answers: the earlier consent is still there.
		await expect(rail(page).getByRole('heading', { name: 'Responses to v1' })).toBeVisible();
		await expect(rail(page)).toContainText('1 of 2');
		await expect(page.getByText('v2 widened it too far')).toBeVisible();

		// The other member can finish the round they were locked out of.
		const theirs = await browser.newContext();
		const them = await theirs.newPage();
		await signIn(them, fixture.member.email, fixture.member.password);
		await visit(them, `${thread}?v=1`);
		await rail(them).getByRole('button', { name: 'Consent' }).click();
		await expect(rail(them)).toContainText('2 of 2');
		await theirs.close();

		// And the steward records v1 on the tally the community actually gave.
		await visit(page, `${thread}?v=1`);
		await page.getByRole('button', { name: 'Freeze v1' }).click();
		const form = page.getByRole('dialog', { name: 'Freeze v1 into a decision' });
		await expect(form.getByLabel('Number present', { exact: true })).toHaveValue('2');
		await tickEveryClause(form);
		await form.getByRole('button', { name: 'Record decision' }).click();
		await expect(page).toHaveURL(new RegExp(`/c/${fixture.slug}/d/DEC-`));
	});

	test('is a form, so it works with no JavaScript @no-js', async ({ browser }) => {
		const context = await browser.newContext({ javaScriptEnabled: false });
		const page = await context.newPage();

		const fixture = await seed(page);
		await page.goto('/sign-in');
		await page.getByLabel('Email').fill(fixture.email);
		await page.getByLabel('Password').fill(fixture.password);
		await page.getByRole('button', { name: 'Sign in' }).click();

		await page.goto(`/c/${fixture.slug}/discussions`);
		await page.getByLabel('Start a discussion').fill('Moving the question without scripts');
		await page.getByRole('button', { name: 'Start' }).click();

		await page.getByRole('link', { name: 'Revise the proposal' }).click();
		await page.getByLabel('The text a decision would adopt').fill('The first text.');
		await page.getByRole('button', { name: /^Save as v/ }).click();
		await page.getByRole('link', { name: 'Revise the proposal' }).click();
		await page.getByLabel('The text a decision would adopt').fill('The second text.');
		await page.getByRole('button', { name: /^Save as v/ }).click();

		const thread = page.url().split('?')[0]!;
		await page.goto(`${thread}?v=1`);
		await page.getByRole('button', { name: 'Put v1 back on the table' }).click();

		await expect(rail(page).getByRole('heading', { name: 'Responses to v1' })).toBeVisible();
		await expect(rail(page)).toContainText('nobody yet');
		await expect(page.getByText('Put v1 back on the table, from v2.')).toBeVisible();
	});

	test('a member is not offered the control', async ({ page, browser }) => {
		const fixture = await seedWithProposal(page);
		const thread = page.url().split('?')[0]!;
		await revise(page, 'The later text.', 'reworded');

		const theirs = await browser.newContext();
		const them = await theirs.newPage();
		await signIn(them, fixture.member.email, fixture.member.password);
		await visit(them, `${thread}?v=1`);

		await expect(rail(them)).toContainText('v2 is the version on the table');
		await expect(rail(them).getByRole('button', { name: /Put v1 back/ })).toHaveCount(0);
		await theirs.close();
	});
});

test.describe('the linter, line by line', () => {
	test('annotates the version on the table and names the ambiguous middle', async ({ page }) => {
		const fixture = await seed(page);
		await signIn(page, fixture.email, fixture.password);
		await visit(page, `/c/${fixture.slug}/discussions`);
		await page.getByLabel('Start a discussion').fill('What do we expect of candidates?');
		await page.getByRole('button', { name: 'Start' }).click();

		// A rule and a value in one text — the case a whole-body type could not
		// express, and the one the linter now judges line by line.
		await page.getByRole('link', { name: 'Write a proposal' }).click();
		await expect(page.getByRole('button', { name: /^Save as v/ })).toBeVisible();
		await page
			.getByLabel('The text a decision would adopt')
			.fill(
				'Candidates become full members by a consent decision of the assembly, otherwise they remain candidates. Candidates are expected to show up with humility.'
			);
		await page.getByRole('button', { name: /^Save as v/ }).click();

		const linter = page.getByRole('region', { name: 'Linter on v1' });
		await expect(linter).toBeVisible();

		// The strongest job present, derived and shown — never chosen by anybody.
		await expect(linter).toContainText('Primary job');
		await expect(linter).toContainText('Enforceable');

		// The rule got the enforceable checks; the unlabelled line got the finding
		// the whole change exists for, with all three ways out and none preferred.
		await expect(linter).toContainText('Has a subject');
		await expect(linter).toContainText('The ambiguous middle');
		await expect(linter).toContainText(
			'Make it enforceable · Label it non-binding · Delete the line'
		);
	});

	test('keeps each version judged by the words it actually carries', async ({ page }) => {
		const fixture = await seed(page);
		await signIn(page, fixture.email, fixture.password);
		await visit(page, `/c/${fixture.slug}/discussions`);
		await page.getByLabel('Start a discussion').fill('Who settles what is owed?');
		await page.getByRole('button', { name: 'Start' }).click();

		await page.getByRole('link', { name: 'Write a proposal' }).click();
		await expect(page.getByRole('button', { name: /^Save as v/ })).toBeVisible();
		await page
			.getByLabel('The text a decision would adopt')
			.fill('Members are expected to settle up before they go.');
		await page.getByRole('button', { name: /^Save as v/ }).click();
		await expect(page.getByRole('region', { name: 'Linter on v1' })).toContainText(
			'The ambiguous middle'
		);

		// v2 answers the finding, and is judged on its own words.
		await revise(
			page,
			'Members must settle what is owed within three months, otherwise the departure is not recorded.',
			'named the window'
		);
		const v2 = page.getByRole('region', { name: 'Linter on v2' });
		await expect(v2).toBeVisible();
		await expect(v2).not.toContainText('The ambiguous middle');

		// And v1 still carries the verdict it was given — the result describes the
		// text it read, and is never recomputed by opening the page.
		await versions(page).getByRole('link', { name: 'v1' }).click();
		await expect(page.getByRole('region', { name: 'Linter on v1' })).toContainText(
			'The ambiguous middle'
		);
	});
});

/**
 * The panel as steps in the order a member goes through them.
 * `openspec/changes/discussion-panel-and-freeze-summary` D1–D3.
 */
test.describe('the panel, as steps', () => {
	/** Each rendered step's number and heading, top to bottom. */
	const stepsOf = (page: Page) =>
		rail(page)
			.locator('[data-step]')
			.evaluateAll((sections) =>
				sections.map((section) => [
					Number((section as HTMLElement).dataset.step),
					section.querySelector('h3')?.textContent?.trim()
				])
			);

	test('a steward sees five, numbered in order, while a round is open', async ({ page }) => {
		await seedWithProposal(page);
		await rail(page).getByRole('button', { name: 'Consent' }).click();
		await expect(rail(page)).toContainText('1 of 2');

		expect(await stepsOf(page)).toEqual([
			[1, 'The text of v1'],
			[2, 'Responses to v1'],
			[3, 'What it takes to pass'],
			[4, 'Linter on v1'],
			[5, 'Record a decision']
		]);
	});

	test('a member sees no Record step, and the numbers do not skip', async ({ page, browser }) => {
		const fixture = await seedWithProposal(page);
		const thread = page.url().split('?')[0]!;

		const theirs = await browser.newContext();
		const member = await theirs.newPage();
		await signIn(member, fixture.member.email, fixture.member.password);
		await visit(member, thread);
		// No round yet, so no "to pass" either: Check is the third step.
		expect(await stepsOf(member)).toEqual([
			[1, 'The text of v1'],
			[2, 'Responses to v1'],
			[3, 'Linter on v1']
		]);
		await theirs.close();
	});

	test('an objection sits in the Respond step, with the answer form', async ({ page }) => {
		await seedWithProposal(page);
		await rail(page).getByPlaceholder('Add a reason — optional on all three…').fill('Too loose.');
		await rail(page).getByRole('button', { name: 'Object' }).click();

		const respond = rail(page).getByRole('region', { name: 'Responses to v1' });
		await expect(respond.getByRole('region', { name: 'Open objections' })).toContainText(
			'Too loose.'
		);
	});

	test("the linter's findings are one tap away, its summary is not", async ({ page }) => {
		const fixture = await seed(page);
		await signIn(page, fixture.email, fixture.password);
		await visit(page, `/c/${fixture.slug}/discussions`);
		await page.getByLabel('Start a discussion').fill('Who settles what is owed?');
		await page.getByRole('button', { name: 'Start' }).click();
		await page.getByRole('link', { name: 'Write a proposal' }).click();
		await expect(page.getByRole('button', { name: /^Save as v/ })).toBeVisible();
		await page
			.getByLabel('The text a decision would adopt')
			.fill('Members are expected to settle up before they go.');
		await page.getByRole('button', { name: /^Save as v/ }).click();

		const linter = rail(page).getByRole('region', { name: 'Linter on v1' });
		await expect(linter).toContainText('a job the linter could place');
		const finding = linter.getByText('The ambiguous middle', { exact: false });
		await expect(finding).toBeHidden();

		await linter.getByText(/^Findings, line by line ·/).click();
		await expect(finding).toBeVisible();
	});

	test('on a phone, the steps scroll down and never sideways', async ({ page }) => {
		await page.setViewportSize({ width: 375, height: 740 });
		await seedWithProposal(page);
		await rail(page).getByRole('button', { name: 'Consent' }).click();
		await expect(rail(page)).toContainText('1 of 2');

		await rail(page).getByRole('region', { name: 'Linter on v1' }).scrollIntoViewIfNeeded();
		const sideways = await page.evaluate(
			() => document.documentElement.scrollWidth > document.documentElement.clientWidth
		);
		expect(sideways).toBe(false);
	});
});
