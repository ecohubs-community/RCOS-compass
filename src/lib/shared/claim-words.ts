import { joinsAcrossHyphen } from './hyphenation.js';

/**
 * The words of a claim that rests on several passages, joined back into text
 * (`multi-passage-evidence`, design decision 7) — the draft a definition starts
 * from, the quote a definition names as its source, the words a card shows.
 *
 * Between two parts:
 *
 * - a word the page broke with a hyphen joins without it, by the extractor's own
 *   rule (`joinsAcrossHyphen`), so "regen-" + "erative" is one word again;
 * - a part that ends a sentence starts a new paragraph, because two separate
 *   rules are two paragraphs;
 * - anything else continues with a space: a paragraph that broke across a page
 *   becomes one paragraph again.
 *
 * One part is returned exactly as given, so a one-part claim reads as it
 * always has.
 */
export function claimWords(parts: readonly string[]): string {
	if (parts.length === 1) return parts[0]!;
	let joined = '';
	for (const raw of parts) {
		const part = raw.trim();
		if (part === '') continue;
		if (joined === '') joined = part;
		else if (joinsAcrossHyphen(joined, part)) joined = joined.slice(0, -1) + part;
		else if (ENDS_SENTENCE.test(joined)) joined += `\n\n${part}`;
		else joined += ` ${part}`;
	}
	return joined;
}

/** Sentence-final punctuation, after any closing quotes or brackets. */
const ENDS_SENTENCE = /[.!?:;…]["'”’»)\]]*$/u;
