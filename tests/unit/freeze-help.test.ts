import { afterEach, describe, expect, it } from 'vitest';
import { FREEZE_HELP, HELP } from '../../src/lib/help/registry.js';
import { baseLocale, locales, overwriteGetLocale } from '../../src/lib/paraglide/runtime.js';

/**
 * Every freeze field explains itself, in the reader's language.
 * `openspec/changes/discussion-panel-and-freeze-summary`, decisions —
 * "Every freeze field explains itself".
 *
 * The entries read the message registry through getters, so the language is
 * the one active when the `?` is opened, not the one active at import. These
 * pin both: each field has an entry, and switching the locale switches the
 * words without re-importing anything.
 */
const FIELDS = [
	'freeze_title',
	'freeze_type',
	'freeze_mechanism',
	'freeze_threshold',
	'freeze_present',
	'freeze_in_favour',
	'freeze_attendees',
	'freeze_review',
	'freeze_rationale',
	'freeze_answers',
	'freeze_target'
] as const;

afterEach(() => overwriteGetLocale(() => baseLocale));

describe('freeze help', () => {
	it('has an entry for every field, reachable by the id HelpTip takes', () => {
		expect(Object.keys(FREEZE_HELP).sort()).toEqual([...FIELDS].sort());
		for (const id of FIELDS) expect(HELP[id]).toBe(FREEZE_HELP[id]);
	});

	it.each(locales)('says what, and why, in %s', (locale) => {
		overwriteGetLocale(() => locale);
		for (const id of FIELDS) {
			const entry = HELP[id]!;
			expect(entry.title.trim(), `${locale} ${id} title`).not.toBe('');
			expect(entry.what.trim(), `${locale} ${id} what`).not.toBe('');
			expect(entry.why.trim(), `${locale} ${id} why`).not.toBe('');
		}
	});

	it('follows the locale at read time, not at import', () => {
		overwriteGetLocale(() => 'en');
		const english = HELP.freeze_attendees!.why;
		overwriteGetLocale(() => 'de');
		expect(HELP.freeze_attendees!.why).not.toBe(english);
	});

	it('says names go outside the community only with consent and the community setting', () => {
		overwriteGetLocale(() => 'en');
		const { what, why } = HELP.freeze_attendees!;
		// What the box changes, as `services/attribution.ts` implements it.
		expect(why).toContain('not who');
		expect(why).toContain('only if that person agreed');
		expect(why).toContain('publishing setting allows names');
		expect(why).toContain('Nobody can agree for someone else');
		expect(what).toContain('may be named outside the community');
	});
});
