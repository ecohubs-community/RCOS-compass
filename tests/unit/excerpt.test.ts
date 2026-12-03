import { describe, expect, it } from 'vitest';
import { findExcerpt } from '../../src/lib/shared/excerpt.js';
import { joinsAcrossHyphen } from '../../src/lib/shared/hyphenation.js';

/**
 * Words a member selected, found in the passage text they were selected from.
 * `pdf-selection-mapping`, "A selection maps to the words the member selected".
 */

const slice = (text: string, found: { start: number; end: number } | null) =>
	found ? text.slice(found.start, found.end) : null;

describe('the hyphen rule the extractor and the matcher share', () => {
	it('joins a word split before a lowercase letter', () => {
		expect(joinsAcrossHyphen('the housekeeping commit-', 'tee, and')).toBe(true);
	});

	it('keeps a hyphen before a capital, a digit or after a non-letter', () => {
		expect(joinsAcrossHyphen('Valle-', 'Verde')).toBe(false);
		expect(joinsAcrossHyphen('pages 3-', '5')).toBe(false);
		expect(joinsAcrossHyphen('2024 -', 'the')).toBe(false);
	});
});

describe('finding the selected words in a passage', () => {
	const text =
		'Quiet hours are agreed each season by the housekeeping committee, and posted on the board beside the kitchen.';

	it('finds words exactly as stored', () => {
		expect(slice(text, findExcerpt(text, 'posted on the board'))).toBe('posted on the board');
	});

	it('ignores a line break the page drew where the text has a space', () => {
		expect(slice(text, findExcerpt(text, 'each season\nby the'))).toBe('each season by the');
	});

	it('ignores a missing space between two runs, and an extra one', () => {
		expect(slice(text, findExcerpt(text, 'eachseason'))).toBe('each season');
		expect(slice(text, findExcerpt(text, 'kit chen'))).toBe('kitchen');
	});

	it('finds a word the page shows hyphenated across a line, and returns it as stored', () => {
		expect(slice(text, findExcerpt(text, 'housekeeping commit-\ntee, and'))).toBe(
			'housekeeping committee, and'
		);
		// Some browsers drop the line break from the selection string entirely.
		expect(slice(text, findExcerpt(text, 'commit-tee'))).toBe('committee');
	});

	it('keeps a hyphen the text itself has', () => {
		const stored = 'A self-governing body, formed by the assembly.';
		expect(slice(stored, findExcerpt(stored, 'self-governing'))).toBe('self-governing');
	});

	it('does not invent a join the rule forbids', () => {
		const stored = 'Members of ValleVerde meet monthly.';
		expect(findExcerpt(stored, 'Valle-Verde')).toBeNull();
	});

	it('picks the occurrence nearest to where the selection began', () => {
		const twice =
			'The council decides who joins. Members meet monthly. In a dispute, the council decides last.';
		const first = twice.indexOf('the council decides');
		const second = twice.lastIndexOf('the council decides');

		expect(findExcerpt(twice, 'the council decides', second - 3)).toEqual({
			start: second,
			end: second + 'the council decides'.length
		});
		expect(findExcerpt(twice, 'the council decides', first + 2)?.start).toBe(first);
	});

	it('takes the first occurrence when it is not told where the selection began', () => {
		const twice = 'one two one two';
		expect(findExcerpt(twice, 'one two')).toEqual({ start: 0, end: 7 });
	});

	it('tells two occurrences on one line apart by how far along the line they are', () => {
		const line = 'yes or no, yes or no';
		expect(findExcerpt(line, 'yes or no', 12)).toEqual({ start: 11, end: 20 });
		expect(findExcerpt(line, 'yes or no', 1)).toEqual({ start: 0, end: 9 });
	});

	it('returns nothing for words the passage does not contain', () => {
		expect(findExcerpt(text, 'the garden shed')).toBeNull();
	});

	it('returns nothing for an empty or blank selection', () => {
		expect(findExcerpt(text, '')).toBeNull();
		expect(findExcerpt(text, ' \n\t')).toBeNull();
	});

	it('maps back to the stored indices when the text has runs of whitespace', () => {
		const spaced = 'One  line\n\nand   another.';
		expect(slice(spaced, findExcerpt(spaced, 'line and'))).toBe('line\n\nand');
	});
});

/**
 * A selection that runs from one paragraph into another, reported once per
 * paragraph with the whole selection's words. `multi-passage-evidence`, design
 * decision 3.
 */
describe('a selection that runs across paragraphs', () => {
	const foot =
		'Members meet monthly. A member who wishes to leave gives sixty days notice, and the';
	const top = 'community settles their share of the commons within the following season.';
	// What the browser hands over for a drag from "A member" on page 2 to
	// "commons" on page 3 in the original view: a line break, the running footer
	// and the next page's number between the halves.
	const dragged =
		'A member who wishes to leave gives sixty\ndays notice, and the\nBylaws 2019 — 2\ncommunity settles their share of the commons';

	it('takes the first paragraph from where the selection began to its end', () => {
		expect(slice(foot, findExcerpt(foot, dragged, 22, 'toEnd'))).toBe(
			'A member who wishes to leave gives sixty days notice, and the'
		);
	});

	it('takes the last paragraph from its start to where the selection ended, past the footer', () => {
		expect(slice(top, findExcerpt(top, dragged, null, 'fromStart'))).toBe(
			'community settles their share of the commons'
		);
	});

	it('takes a paragraph in between whole', () => {
		expect(findExcerpt('Quorum is half.', dragged, null, 'all')).toEqual({ start: 0, end: 15 });
	});

	it('skips the ¶ link the text view puts in the selection', () => {
		const inText = 'sixty days notice, and the\n¶3\ncommunity settles their share';
		expect(slice(top, findExcerpt(top, inText, null, 'fromStart'))).toBe(
			'community settles their share'
		);
	});

	it('finds the first paragraph-s share even when the selection began on a word it repeats', () => {
		const repeats = 'the notice is the notice, and the';
		// The selection began at the second "the notice".
		expect(slice(repeats, findExcerpt(repeats, 'the notice, and the community', 17, 'toEnd'))).toBe(
			'the notice, and the'
		);
	});

	it('finds nothing when the paragraph does not end the way the selection runs on', () => {
		expect(findExcerpt(foot, 'Members meet monthly.', 0, 'toEnd')).toBeNull();
		expect(findExcerpt(top, 'nothing like it', null, 'fromStart')).toBeNull();
	});

	it('rejoins a word the page break hyphenated', () => {
		const ends = 'The commons are held in regen-';
		expect(slice(ends, findExcerpt(ends, 'held in regen-\nerative trust', 15, 'toEnd'))).toBe(
			'held in regen-'
		);
	});
});
