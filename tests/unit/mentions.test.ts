import { describe, expect, it } from 'vitest';
import {
	mentionsToNames,
	namesToMentions,
	unresolvedMentions
} from '../../src/lib/shared/mentions.js';

const members = [
	{ token: '@M-0001', label: 'Ana Restrepo' },
	{ token: '@M-0002', label: 'Lena Vogt' },
	{ token: '@M-0003', label: 'Ana' },
	{ token: '@M-0004', label: 'Tomás Herrera' },
	{ token: '@M-0005', label: 'Sam' },
	{ token: '@M-0006', label: 'Sam' }
];

describe('a mention is written as a name and kept as a number', () => {
	it('turns a name into the number of the one member who carries it', () => {
		expect(namesToMentions('Over to you @Lena Vogt.', members)).toBe('Over to you @M-0002.');
	});

	it('reads the longest name, so "@Ana Restrepo" is not "@Ana" and some text', () => {
		expect(namesToMentions('@Ana Restrepo and @Ana', members)).toBe('@M-0001 and @M-0003');
	});

	it('matches regardless of case and keeps accents', () => {
		expect(namesToMentions('cc @tomás herrera', members)).toBe('cc @M-0004');
	});

	it('leaves a name two members share as text, rather than telling the wrong one', () => {
		expect(namesToMentions('@Sam, can you?', members)).toBe('@Sam, can you?');
	});

	it('leaves an address and a name run into a word alone', () => {
		expect(namesToMentions('mail ana@Lena Vogt.org or @Lena Vogtish', members)).toBe(
			'mail ana@Lena Vogt.org or @Lena Vogtish'
		);
	});

	it('leaves a number that was typed as a number', () => {
		expect(namesToMentions('@M-0002 said so', members)).toBe('@M-0002 said so');
	});

	it('turns numbers back into names for an edit box, and back again unchanged', () => {
		const stored = 'Ask @M-0002 and @M-0001, not @M-0099.';
		const shown = mentionsToNames(stored, members);
		expect(shown).toBe('Ask @Lena Vogt and @Ana Restrepo, not @M-0099.');
		expect(namesToMentions(shown, members)).toBe(stored);
	});

	it('keeps the number of a member whose name is shared, so saving keeps the mention', () => {
		expect(mentionsToNames('@M-0005', members)).toBe('@M-0005');
	});
});

describe('a first name, which is what people type', () => {
	it('mentions the one member who carries it', () => {
		expect(namesToMentions('@Lena can you check?', members)).toBe('@M-0002 can you check?');
		expect(namesToMentions('cc @tomás', members)).toBe('cc @M-0004');
	});

	it('still reads the whole name first', () => {
		expect(namesToMentions('@Lena Vogt and @Lena', members)).toBe('@M-0002 and @M-0002');
	});

	it("gives a first name that is somebody else's whole label to that somebody", () => {
		// "Ana" is a member's whole label, and Ana Restrepo's first name.
		expect(namesToMentions('@Ana', members)).toBe('@M-0003');
	});

	it('never reads a first name inside a stored number', () => {
		// "M" is a first name here, and every stored mention starts with "@M-".
		const withM = [
			{ token: '@M-0002', label: 'Lena Vogt' },
			{ token: '@M-0007', label: 'M Chen' }
		];
		expect(namesToMentions('@Lena Vogt and @M', withM)).toBe('@M-0002 and @M-0007');
		expect(namesToMentions('kept: @M-0002', withM)).toBe('kept: @M-0002');
		const twoMs = [...withM, { token: '@M-0008', label: 'M Okafor' }];
		expect(unresolvedMentions('@M-0002, @M-0007', twoMs)).toEqual([]);
		expect(unresolvedMentions('@M, see this', twoMs)).toEqual([{ name: 'M', count: 2 }]);
	});

	it('leaves a first name two members share as text', () => {
		const two = [
			{ token: '@M-0001', label: 'Ana Restrepo' },
			{ token: '@M-0002', label: 'Ana Silva' }
		];
		expect(namesToMentions('@Ana, thoughts?', two)).toBe('@Ana, thoughts?');
		expect(namesToMentions('@Ana Silva, thoughts?', two)).toBe('@M-0002, thoughts?');
	});
});

describe('telling the writer a name reached nobody', () => {
	const two = [
		{ token: '@M-0001', label: 'Ana Restrepo' },
		{ token: '@M-0002', label: 'Ana Silva' },
		{ token: '@M-0003', label: 'Lena Vogt' }
	];

	it('names a first name several members share, and how many', () => {
		expect(unresolvedMentions('@Ana, thoughts?', two)).toEqual([{ name: 'Ana', count: 2 }]);
	});

	it('says it once however often it was written', () => {
		expect(unresolvedMentions('@Ana and again @ana', two)).toEqual([{ name: 'Ana', count: 2 }]);
	});

	it('says nothing about a mention that resolved', () => {
		const saved = namesToMentions('@Lena and @Ana Silva', two);
		expect(unresolvedMentions(saved, two)).toEqual([]);
	});

	it("says nothing about an at-sign that is not a member's name", () => {
		expect(unresolvedMentions('meet @home, or mail ana@example.org', two)).toEqual([]);
	});

	it('names a whole label two members share', () => {
		expect(unresolvedMentions('@Sam, can you?', members)).toEqual([{ name: 'Sam', count: 2 }]);
	});
});
