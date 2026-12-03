import { joinsAcrossHyphen } from './hyphenation.js';

/**
 * Which part of a paragraph a selection covers (`multi-passage-evidence`,
 * design decision 3):
 *
 * - `within` — it starts and ends inside this paragraph;
 * - `toEnd` — it starts here and runs on past the paragraph's end;
 * - `fromStart` — it started in an earlier paragraph and ends here;
 * - `all` — it started before this paragraph and ends after it.
 */
export type Reach = 'within' | 'toEnd' | 'fromStart' | 'all';

/**
 * Words a member selected, for one paragraph, in either view, before they are
 * matched to its text: `near` is roughly where in the passage text the selection
 * began, or null when that is not known. A selection that runs across several
 * paragraphs arrives as one of these per paragraph, each carrying the whole
 * selection's words and its own `reach`; the matcher picks out its share.
 */
export type SelectedWords = {
	passageId: string;
	words: string;
	near: number | null;
	/** Absent means `within`, the only kind there was before. */
	reach?: Reach;
};

/** At most this many passages make one claim — the service refuses more. */
export const MAX_PARTS = 12;

/**
 * Where the words a member selected sit in a passage's stored text. The one
 * matcher for both views of a document (`pdf-selection-mapping`, design
 * decision 4); the excerpt range it returns is what `mapPassage` stores.
 *
 * The selection and the stored text say the same words differently:
 *
 * - **whitespace** — a line break rendered where the text has a space, a space
 *   the page shows between two runs the extractor joined, or none where it put
 *   one. So the comparison ignores whitespace entirely, and maps back to the
 *   stored text's own indices;
 * - **a word hyphenated across a line** — drawn with its hyphen, stored without
 *   it. A hyphen in the selection may be skipped wherever the extractor's own
 *   rule (`joinsAcrossHyphen`) would have joined there;
 * - **a phrase the paragraph says twice** — the member selected one of them.
 *   `near`, an approximate offset into the stored text of where the selection
 *   began, picks the occurrence closest to it.
 *
 * `reach` says which share of a selection across paragraphs this one is
 * (`multi-passage-evidence`, design decision 3): `toEnd` finds where the words
 * begin and runs to the end of the text, `fromStart` finds where they stop,
 * counting from its start, and `all` is the whole paragraph.
 *
 * Returns null when the words are not in the text, or there are none: the
 * caller offers the paragraph whole rather than a guess.
 */
export function findExcerpt(
	text: string,
	words: string,
	near: number | null = null,
	reach: Reach = 'within'
): { start: number; end: number } | null {
	if (reach === 'all') return text.trim() === '' ? null : { start: 0, end: text.length };
	// The stored text without whitespace, and where each character came from.
	const chars: string[] = [];
	const at: number[] = [];
	for (let index = 0; index < text.length; index++) {
		if (!/\s/u.test(text[index]!)) {
			chars.push(text[index]!);
			at.push(index);
		}
	}
	// UTF-16 units on both sides, so the indices agree with `text`'s.
	const joined = words.replace(/\s+/gu, '');
	const wanted = joined.split('');
	if (wanted.length === 0) return null;

	/**
	 * The index in `chars` just past a match of `wanted[skip…]` starting at
	 * `from`, or -1. With `toEnd`, the match succeeds when the *text* runs out —
	 * the rest of the words belong to the next paragraph — and only then.
	 */
	function matchFrom(from: number, skip = 0, toEnd = false): number {
		let i = from;
		let j = skip;
		while (j < wanted.length) {
			if (i < chars.length && chars[i] === wanted[j]) {
				i++;
				j++;
			} else if (
				wanted[j] === '-' &&
				j > 0 &&
				joinsAcrossHyphen(joined.slice(0, j + 1), joined.slice(j + 1))
			) {
				j++;
			} else if (toEnd && i === chars.length && i > from) {
				return i;
			} else {
				return -1;
			}
		}
		return toEnd ? (i === chars.length ? i : -1) : i;
	}

	if (chars.length === 0) return null;

	if (reach === 'fromStart') {
		// The selection began in an earlier paragraph: skip its head — the earlier
		// words, a running footer, a page number, a ¶ link — until the rest is
		// how this text starts. The fewest skipped is the most of this paragraph.
		for (let skip = 0; skip < wanted.length; skip++) {
			if (wanted[skip] !== chars[0]) continue;
			const past = matchFrom(0, skip);
			if (past > 0) return { start: at[0]!, end: at[past - 1]! + 1 };
		}
		return null;
	}

	let best: { start: number; end: number } | null = null;
	for (let from = 0; from < chars.length; from++) {
		if (chars[from] !== wanted[0]) continue;
		const past = matchFrom(from, 0, reach === 'toEnd');
		if (past === -1) continue;
		const found = { start: at[from]!, end: at[past - 1]! + 1 };
		if (near === null) return found;
		if (!best || Math.abs(found.start - near) < Math.abs(best.start - near)) best = found;
	}
	return best;
}
