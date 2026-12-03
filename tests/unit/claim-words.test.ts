import { describe, expect, it } from 'vitest';
import { claimWords } from '../../src/lib/shared/claim-words.js';

/**
 * A claim's parts joined back into text: the draft a definition starts from.
 * `multi-passage-evidence`, design decision 7.
 */
describe('joining the parts of a claim', () => {
	it('returns one part exactly as stored', () => {
		expect(claimWords(['  A member may leave.  '])).toBe('  A member may leave.  ');
	});

	it('continues a paragraph the page broke mid-sentence', () => {
		expect(
			claimWords(['A member who leaves gives sixty days notice, and the', 'community settles.'])
		).toBe('A member who leaves gives sixty days notice, and the community settles.');
	});

	it('starts a new paragraph after a sentence that ended', () => {
		expect(claimWords(['Members meet monthly.', 'Quorum is half.'])).toBe(
			'Members meet monthly.\n\nQuorum is half.'
		);
		expect(claimWords(['They said “enough.”', 'Then they left.'])).toBe(
			'They said “enough.”\n\nThen they left.'
		);
	});

	it('rejoins a word hyphenated across the break, by the extractor-s rule', () => {
		expect(claimWords(['held in regen-', 'erative trust'])).toBe('held in regenerative trust');
		expect(claimWords(['the Valle-', 'Verde commons'])).toBe('the Valle- Verde commons');
	});

	it('leaves out empty parts', () => {
		expect(claimWords(['One rule.', '  ', 'Another.'])).toBe('One rule.\n\nAnother.');
	});
});
