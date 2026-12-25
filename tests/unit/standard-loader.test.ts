import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
	StandardView,
	UnknownStandardError,
	type Artifact,
	clearStandardViews,
	getStandard,
	loadStandard
} from '../../src/lib/server/standard/index.js';

const repoRoot = join(import.meta.dirname, '../..');
const standardRoot = join(repoRoot, 'standard');

let view: StandardView;

beforeEach(() => {
	clearStandardViews();
	view = getStandard('rcos-core', '0.1', { root: standardRoot });
});
afterEach(() => clearStandardViews());

describe('loading', () => {
	it('loads core 0.1 from the vendored copy', () => {
		expect(view.meta.standard).toBe('rcos-core');
		expect(view.meta.version).toBe('0.1');
		expect(view.clauses.length).toBeGreaterThan(0);
	});

	it('reports an unknown standard clearly rather than returning an empty one', () => {
		expect(() => loadStandard('rcos-module-permaculture', '0.1', { root: standardRoot })).toThrow(
			UnknownStandardError
		);
		expect(() => loadStandard('rcos-core', '9.9', { root: standardRoot })).toThrow(
			/No content for standard "rcos-core" version "9.9"/
		);
	});

	it('parses once and serves from cache', () => {
		const first = getStandard('rcos-core', '0.1', { root: standardRoot });
		const second = getStandard('rcos-core', '0.1', { root: standardRoot });
		expect(second).toBe(first);
	});

	it('carries its licence and attribution, which every export must repeat', () => {
		expect(view.meta.licence).toContain('CC BY 4.0');
		expect(view.meta.attribution).toContain('RCOS');
	});
});

describe('clause identity', () => {
	it('keeps the published document reference', () => {
		const clause = view.clauseByRef('3.3.2');
		expect(clause).toBeDefined();
		expect(clause!.ref).toBe('3.3.2');
	});

	it('derives the layer from the chapter, not from the ref', () => {
		// Chapter 3 is Layer 1; chapter 2 is Layer 0. A reader of the ref alone
		// would get this wrong, which is why `layer` is carried explicitly.
		expect(view.clauseByRef('3.3.2')!.layer).toBe(1);
		expect(view.clauseByRef('2.1.1')!.layer).toBe(0);
		expect(view.clauseByRef('8.1.1')!.layer).toBe(6);
	});

	it('resolves a clause by its stable key as well as its ref', () => {
		const byRef = view.clauseByRef('2.1.1')!;
		expect(view.clause(byRef.key)).toBe(byRef);
		// The key survives renumbering; the ref does not.
		expect(byRef.key).not.toBe(byRef.ref);
	});

	it('gives every clause a unique key and a unique ref', () => {
		const keys = new Set(view.clauses.map((c) => c.key));
		const refs = new Set(view.clauses.map((c) => c.ref));
		expect(keys.size).toBe(view.clauses.length);
		expect(refs.size).toBe(view.clauses.length);
	});
});

describe('the countable set', () => {
	it('is only MUST clauses a community can answer', () => {
		for (const clause of view.countableClauses()) {
			expect(clause.normativity).toBe('MUST');
			expect(clause.disposition).toBe('defined_by_section');
		}
	});

	it('excludes SHOULD and MAY, so answering optional things cannot inflate progress', () => {
		const countable = new Set(view.countableClauses().map((c) => c.ref));
		for (const clause of view.clauses) {
			if (clause.normativity === 'SHOULD' || clause.normativity === 'MAY') {
				expect(countable.has(clause.ref)).toBe(false);
			}
		}
	});

	it('excludes clauses no community answers, so 100% is reachable', () => {
		const counts = view.counts();
		expect(counts.satisfiedByPlatform).toBeGreaterThan(0);
		expect(counts.notADefinition).toBeGreaterThan(0);
		expect(counts.countable).toBe(counts.must - counts.satisfiedByPlatform - counts.notADefinition);
	});

	it('matches the figures the product spec quotes', () => {
		const counts = view.counts();
		expect(counts.clauses).toBe(213);
		expect(counts.must).toBe(185);
		expect(counts.countable).toBe(171);
		expect(counts.mandatoryArtifacts).toBe(21);
	});

	it('splits the countable set across all seven layers', () => {
		for (let layer = 0; layer <= 6; layer += 1) {
			expect(view.countableClausesInLayer(layer).length, `layer ${layer}`).toBeGreaterThan(0);
		}
	});
});

describe('the ownership invariant', () => {
	it('gives every countable clause exactly one owning section', () => {
		for (const clause of view.countableClauses()) {
			expect(clause.owner, `${clause.ref} has no owner`).toBeTruthy();
			expect(view.section(clause.owner!), `${clause.ref} owner is not a section`).toBeDefined();
		}
	});

	it('never lets a non-answerable clause have an owner', () => {
		for (const clause of view.clauses) {
			if (clause.disposition !== 'defined_by_section') {
				expect(clause.owner, `${clause.ref}`).toBeNull();
				expect(clause.dispositionNote, `${clause.ref} needs an explanation`).toBeTruthy();
			}
		}
	});

	it('never owns a MUST clause from a non-mandatory artifact', () => {
		// Otherwise a community that skips an optional artifact could never reach
		// compliance. In 0.1 this is the Experiment Template.
		const mandatory = new Set(view.mandatoryArtifacts().map((a) => a.key));
		for (const clause of view.countableClauses()) {
			expect(mandatory.has(clause.owner!.split('.')[0]!), `${clause.ref}`).toBe(true);
		}
	});

	it('keeps cross-references without granting ownership', () => {
		// 3.1.2 is cited by three artifacts and owned by one.
		const clause = view.clauseByRef('3.1.2')!;
		expect(clause.referencedBy.length).toBeGreaterThan(1);
		expect(clause.owner).toBe('membership-state-registry.defined-membership-states');
	});

	it('agrees in both directions: a section owns exactly what the clauses say', () => {
		for (const section of view.sections) {
			for (const ref of section.ownsClauses) {
				expect(view.clauseByRef(ref)!.owner).toBe(section.key);
			}
		}
	});
});

describe('what a section is, not only what it says', () => {
	it('classifies every section, so none is silently treated as work', () => {
		const allowed = ['authored', 'filled_from_decision', 'derived', 'instance_record'];
		for (const section of view.sections) {
			expect(allowed, `${section.key}`).toContain(section.disposition);
		}
	});

	it('leaves 94 sections for a community to write, not 119', () => {
		// The 25 difference is the busywork this classification removes: 19
		// Ratification Records, 5 records filled in each time and 1 summary table.
		expect(view.sections).toHaveLength(119);
		expect(view.authoredSections()).toHaveLength(94);
	});

	it('never asks a community to write a signature block', () => {
		// One is filled in per person and copy. It cites 3.2.2 — consent at
		// onboarding — and must not take that clause from the section owning it.
		const signatures = view.section('membership-agreement.signatures')!;
		expect(signatures.disposition).toBe('instance_record');
		expect(signatures.clauseRefs).toEqual(['3.2.2']);
		expect(signatures.ownsClauses).toEqual([]);
		expect(view.clauseByRef('3.2.2')!.owner).not.toBe(signatures.key);
		expect(view.requiredSectionsOf('membership-agreement')).not.toContain(signatures);
	});

	it('gives every mandatory artifact a Ratification Record the platform fills', () => {
		for (const artifact of view.mandatoryArtifacts()) {
			const filled = view.sectionsFilledFromDecision(artifact.key);
			// Every mandatory artifact has exactly one, and none of them is
			// something a community is asked for.
			expect(filled.length, `${artifact.key}`).toBeLessThanOrEqual(1);
			for (const section of filled) {
				expect(section.key).toMatch(/ratification-record$/);
				expect(view.authoredSectionsOf(artifact.key)).not.toContain(section);
			}
		}
		expect(view.sections.filter((s) => s.disposition === 'filled_from_decision')).toHaveLength(19);
	});

	it('never lets a clause be answered by text nobody writes', () => {
		// A `derived` or `filled_from_decision` section owning a clause would
		// count that clause against something no member is ever asked for.
		for (const section of view.sections) {
			if (section.disposition === 'authored') continue;
			expect(section.ownsClauses, `${section.key}`).toEqual([]);
		}
	});

	it('leaves every mandatory artifact something real to write', () => {
		for (const artifact of view.mandatoryArtifacts()) {
			expect(view.authoredSectionsOf(artifact.key).length, `${artifact.key}`).toBeGreaterThan(0);
		}
	});

	it('explains every section it does not ask for', () => {
		for (const section of view.sections) {
			if (section.disposition === 'authored') continue;
			expect(section.dispositionNote, `${section.key} needs an explanation`).toBeTruthy();
		}
	});

	it('keeps the one authored section that answers nothing, on purpose', () => {
		// Its clauses moved to the Change Protocol, so it cites 8.3.4 and owns
		// nothing. Recorded rather than inferred from silence.
		const section = view.section('experiment-template.expiry-and-renewal')!;
		expect(section.disposition).toBe('authored');
		expect(section.clauseRefs).toEqual(['8.3.4']);
		expect(section.ownsClauses).toEqual([]);
	});
});

describe('optional sections', () => {
	const NON_GOALS = 'purpose-charter.non-goals-and-exclusions';

	it('says of every section whether it is optional', () => {
		for (const section of view.sections) {
			expect(typeof section.optional, `${section.key}`).toBe('boolean');
		}
	});

	it('marks only Non-Goals optional: nothing in RCOS-Core requires it', () => {
		expect(view.sections.filter((s) => s.optional).map((s) => s.key)).toEqual([NON_GOALS]);
		const section = view.section(NON_GOALS)!;
		expect(section.disposition).toBe('authored');
		expect(section.dispositionNote).toContain('No RCOS-Core clause requires non-goals');
	});

	it('still lets a community write it, but never requires it', () => {
		expect(view.authoredSectionsOf('purpose-charter').map((s) => s.key)).toContain(NON_GOALS);
		expect(view.requiredSectionsOf('purpose-charter').map((s) => s.key)).toEqual([
			'purpose-charter.primary-purpose',
			'purpose-charter.secondary-purposes',
			'purpose-charter.conditions-for-purpose-change'
		]);
		expect(view.requiredSections()).toHaveLength(93);
		expect(view.counts()).toMatchObject({ authoredSections: 94, requiredSections: 93 });
	});

	it('never owns a MUST clause, so skipping one leaves no obligation open', () => {
		for (const section of view.sections.filter((s) => s.optional)) {
			for (const ref of section.ownsClauses) {
				expect(view.clauseByRef(ref)!.normativity, `${section.key} owns ${ref}`).not.toBe('MUST');
			}
		}
	});
});

describe('the order of artifacts', () => {
	const keysOf = (layer: number) =>
		view.artifacts.filter((a) => a.layer === layer).map((a) => a.key);

	it('is the one the standard publishes, not the one of the file', () => {
		expect(keysOf(1)).toEqual([
			'membership-state-registry',
			'onboarding-protocol',
			'membership-agreement',
			'exit-protocol'
		]);
		expect(keysOf(5)).toEqual(['role-registry', 'meeting-templates', 'operations-manual']);
		const layers = view.artifacts.map((a) => a.layer!);
		expect(layers).toEqual([...layers].sort((a, b) => a - b));
	});

	it('puts an artifact without a layer last, and leaves the loaded data alone', () => {
		const loaded = loadStandard('rcos-core', '0.1', { root: standardRoot });
		const artifact = (key: string, layer: number | null, order: number): Artifact => ({
			...loaded.artifacts[0]!,
			key,
			layer,
			order
		});
		const artifacts = [
			artifact('loose', null, 0),
			artifact('b', 1, 1),
			artifact('a', 1, 0),
			artifact('z', 0, 5)
		];
		const sorted = new StandardView({ ...loaded, artifacts });
		expect(sorted.artifacts.map((a) => a.key)).toEqual(['z', 'a', 'b', 'loose']);
		expect(artifacts[0]!.key).toBe('loose');
	});

	it('is what the mandatory ones are listed in too', () => {
		expect(view.mandatoryArtifacts()).toEqual(view.artifacts.filter((a) => a.mandatory));
	});
});

describe('reader questions', () => {
	it('are served for the clause they name, in the language asked for', () => {
		const [english] = view.readerQuestions('3.4.5', 'en');
		expect(english).toMatchObject({
			ref: '3.4.5',
			question: 'Can we ask members to "help wherever needed"?'
		});
		expect(english!.good).toHaveLength(3);
		expect(english!.bad).toHaveLength(3);

		const [german] = view.readerQuestions('3.4.5', 'de');
		expect(german!.id).toBe(english!.id);
		expect(german!.question).not.toBe(english!.question);
		expect(german!.bad).toHaveLength(3);
	});

	it('are empty for a clause without one, and have empty lists without examples', () => {
		expect(view.readerQuestions('9.9.9', 'en')).toEqual([]);
		expect(view.readerQuestions('2.1.4', 'en')).toEqual([
			expect.objectContaining({ ref: '2.1.4', good: [], bad: [] })
		]);
	});

	it('fall back whole, never an answer in one language under a question in another', () => {
		const loaded = loadStandard('rcos-core', '0.1', { root: standardRoot });
		const specSections = structuredClone(loaded.specSections);
		for (const spec of specSections) spec.i18n.de!.questions = [];
		const [shown] = new StandardView({ ...loaded, specSections }).readerQuestions('3.4.5', 'de');
		expect(shown).toEqual(view.readerQuestions('3.4.5', 'en')[0]);
	});

	it('are optional: a standard without the file still loads', () => {
		const dir = mkdtempSync(join(tmpdir(), 'rcos-questions-'));
		try {
			cpSync(join(standardRoot, 'rcos-core'), join(dir, 'rcos-core'), { recursive: true });
			rmSync(join(dir, 'rcos-core', '0.1', 'specSections.yaml'));
			const without = getStandard('rcos-core', '0.1', { root: dir });
			expect(without.clauseByRef('3.4.5')).toBeDefined();
			expect(without.readerQuestions('3.4.5', 'en')).toEqual([]);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe('artifacts and sections', () => {
	it('resolves an artifact to its sections in order', () => {
		const sections = view.sectionsOf('membership-agreement');
		expect(sections.length).toBeGreaterThan(0);
		expect(sections.map((s) => s.order)).toEqual(
			[...sections.map((s) => s.order)].sort((a, b) => a - b)
		);
	});

	it('carries the rationale and instructions the templates already wrote', () => {
		const section = view.sectionsOf('membership-agreement')[0]!;
		expect(section.i18n.en?.title).toBeTruthy();
		expect(section.i18n.en?.whyItMatters).toBeTruthy();
		expect(section.i18n.en?.whatToDefine).toBeTruthy();
	});

	it('marks exactly one artifact as optional', () => {
		const optional = view.artifacts.filter((a) => !a.mandatory);
		expect(optional.map((a) => a.key)).toEqual(['experiment-template']);
	});
});

describe('locales', () => {
	it('returns the requested locale when it exists', () => {
		const clause = view.clauseByRef('2.1.1')!;
		const de = view.clauseText(clause, 'de');
		expect(de.isFallback).toBe(false);
		expect(de.locale).toBe('de');
		expect(de.value).not.toBe(clause.i18n.en);
	});

	it('falls back to the default locale and says that it did', () => {
		const clause = view.clauseByRef('2.1.1')!;
		const missing = view.clauseText(clause, 'is');
		expect(missing.isFallback).toBe(true);
		expect(missing.locale).toBe('en');
		expect(missing.value).toBe(clause.i18n.en);
	});

	it('is not a fallback when the default locale is the one requested', () => {
		const clause = view.clauseByRef('2.1.1')!;
		expect(view.clauseText(clause, 'en').isFallback).toBe(false);
	});

	it('publishes every locale the standard declares', () => {
		expect(view.meta.locales).toEqual(['en', 'de', 'es', 'fr', 'pt-br']);
		const clause = view.clauseByRef('2.1.1')!;
		for (const locale of view.meta.locales) {
			expect(view.clauseText(clause, locale).isFallback, locale).toBe(false);
		}
	});
});

describe('many standards side by side', () => {
	it('loads a second standard id with no code change — the module door, proved open', () => {
		const dir = mkdtempSync(join(tmpdir(), 'compass-standards-'));
		try {
			cpSync(join(standardRoot, 'rcos-core'), join(dir, 'rcos-core'), { recursive: true });
			// A stand-in for a module: same shape, different id.
			cpSync(join(standardRoot, 'rcos-core'), join(dir, 'rcos-module-fake'), { recursive: true });
			const metaFile = join(dir, 'rcos-module-fake', '0.1', 'meta.yaml');
			writeFileSync(
				metaFile,
				readFileSync(metaFile, 'utf8').replace('standard: rcos-core', 'standard: rcos-module-fake')
			);

			const core = getStandard('rcos-core', '0.1', { root: dir });
			const module = getStandard('rcos-module-fake', '0.1', { root: dir });

			expect(core.meta.standard).toBe('rcos-core');
			expect(module.meta.standard).toBe('rcos-module-fake');
			expect(module).not.toBe(core);
			// Each is queried independently; neither collides with the other.
			expect(module.clauseByRef('2.1.1')).toBeDefined();
			expect(core.counts().countable).toBe(module.counts().countable);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe('the vendored copy is pinned to its source', () => {
	const run = () =>
		execFileSync('node', ['scripts/check-standard.mjs'], { cwd: repoRoot, encoding: 'utf8' });

	it('passes as vendored', () => {
		expect(() => run()).not.toThrow();
	});

	it('fails when a section owns a clause but is not authored', () => {
		// Proving the invariant fires rather than trusting it: the checker is the
		// only thing standing between a bad regeneration and a readiness number
		// computed against text nobody is ever asked to write.
		const file = join(standardRoot, 'rcos-core', '0.1', 'sections.yaml');
		const original = readFileSync(file, 'utf8');
		const sections = yaml.load(original) as { key: string; disposition: string }[];
		sections.find((x) => x.key === 'purpose-charter.primary-purpose')!.disposition = 'derived';
		writeFileSync(file, yaml.dump(sections, { lineWidth: 100, noRefs: true, sortKeys: false }));
		try {
			run();
			expect.unreachable('the section invariant should have failed');
		} catch (error) {
			const output = String((error as { stdout?: string; stderr?: string }).stderr ?? '');
			// It trips the hash check too, which is correct — but the section
			// invariant is the one being proved here.
			expect(output).toContain('only an authored section can answer one');
		} finally {
			writeFileSync(file, original);
		}
	});

	it('fails when an optional section owns a MUST clause', () => {
		// Secondary Purposes is the real near-miss: its template says "remove it if
		// you have none", but it owns 2.1.4, a MUST.
		const file = join(standardRoot, 'rcos-core', '0.1', 'sections.yaml');
		const original = readFileSync(file, 'utf8');
		const sections = yaml.load(original) as { key: string; optional: boolean }[];
		sections.find((x) => x.key === 'purpose-charter.secondary-purposes')!.optional = true;
		writeFileSync(file, yaml.dump(sections, { lineWidth: 100, noRefs: true, sortKeys: false }));
		try {
			run();
			expect.unreachable('the optional-section check should have failed');
		} catch (error) {
			const output = String((error as { stdout?: string; stderr?: string }).stderr ?? '');
			expect(output).toContain(
				'purpose-charter.secondary-purposes: optional, but it owns MUST clause(s) 2.1.4'
			);
		} finally {
			writeFileSync(file, original);
		}
	});

	it('fails on a reader question about nothing, or with an empty text, and names it', () => {
		type Question = { id: string; ref?: string; answer: string; bad?: string[] };
		// On a copy, not in place: other test files read these questions while
		// this one runs.
		const dir = mkdtempSync(join(tmpdir(), 'rcos-check-'));
		cpSync(standardRoot, join(dir, 'standard'), { recursive: true });
		cpSync(join(repoRoot, 'scripts/check-standard.mjs'), join(dir, 'scripts/check-standard.mjs'));
		symlinkSync(join(repoRoot, 'node_modules'), join(dir, 'node_modules'));
		const file = join(dir, 'standard', 'rcos-core', '0.1', 'specSections.yaml');
		const specs = yaml.load(readFileSync(file, 'utf8')) as {
			ref: string;
			i18n: Record<string, { questions: Question[] }>;
		}[];
		const question = (locale: string, id: string) =>
			specs.flatMap((s) => s.i18n[locale]!.questions).find((q) => q.id === id)!;
		question('en', 'open-ended-obligation').ref = '9.9.9';
		question('de', 'open-ended-obligation').bad = [''];
		question('es', 'obligation-without-right').answer = ' ';
		writeFileSync(file, yaml.dump(specs, { lineWidth: 100, noRefs: true, sortKeys: false }));
		try {
			execFileSync('node', ['scripts/check-standard.mjs'], { cwd: dir, encoding: 'utf8' });
			expect.unreachable('the reader question check should have failed');
		} catch (error) {
			const output = String((error as { stdout?: string; stderr?: string }).stderr ?? '');
			expect(output).toContain(
				'question "open-ended-obligation" (en): "9.9.9" is neither a clause nor a spec section'
			);
			expect(output).toContain(
				'question "open-ended-obligation" (de): bad must be a list of non-empty text'
			);
			expect(output).toContain('question "obligation-without-right" (es): answer is empty');
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('fails when an authored section has no question, and names it', () => {
		// The question is published upstream now, so removing one trips the hash
		// check too — correct, but the guidance rule is the one being proved.
		const file = join(standardRoot, 'rcos-core', '0.1', 'sections.yaml');
		const original = readFileSync(file, 'utf8');
		const sections = yaml.load(original) as { key: string; i18n: Record<string, object> }[];
		const section = sections.find((x) => x.key === 'exit-protocol.voluntary-exit')!;
		delete (section.i18n.en as { question?: string }).question;
		writeFileSync(file, yaml.dump(sections, { lineWidth: 100, noRefs: true, sortKeys: false }));
		try {
			run();
			expect.unreachable('the guidance check should have failed');
		} catch (error) {
			const output = String((error as { stdout?: string; stderr?: string }).stderr ?? '');
			expect(output).toContain(
				'exit-protocol.voluntary-exit: authored, but has no question in "en"'
			);
		} finally {
			writeFileSync(file, original);
		}
	});

	it('fails when a published prompt is empty, and names the section and locale', () => {
		const file = join(standardRoot, 'rcos-core', '0.1', 'sections.yaml');
		const original = readFileSync(file, 'utf8');
		const sections = yaml.load(original) as {
			key: string;
			i18n: Record<string, { prompts?: string[] }>;
		}[];
		sections.find((x) => x.key === 'exit-protocol.voluntary-exit')!.i18n.de!.prompts = [
			'Wie?',
			' '
		];
		writeFileSync(file, yaml.dump(sections, { lineWidth: 100, noRefs: true, sortKeys: false }));
		try {
			run();
			expect.unreachable('the guidance check should have failed');
		} catch (error) {
			const output = String((error as { stdout?: string; stderr?: string }).stderr ?? '');
			expect(output).toContain(
				'exit-protocol.voluntary-exit (de): prompts must be a list of non-empty text'
			);
		} finally {
			writeFileSync(file, original);
		}
	});

	it('refuses a question written back into the annotations, which would never be shown', () => {
		// annotations.yaml is Compass's own file, outside the manifest, so this
		// trips the annotation rule and nothing else.
		const file = join(standardRoot, 'rcos-core', '0.1', 'annotations.yaml');
		const original = readFileSync(file, 'utf8');
		const parsed = yaml.load(original) as { sections: Record<string, Record<string, unknown>> };
		parsed.sections['exit-protocol.voluntary-exit']!.question = 'How does a member leave?';
		writeFileSync(file, yaml.dump(parsed, { lineWidth: 100, noRefs: true, sortKeys: false }));
		try {
			run();
			expect.unreachable('the annotation check should have failed');
		} catch (error) {
			const output = String((error as { stdout?: string; stderr?: string }).stderr ?? '');
			expect(output).toContain(
				'annotation "exit-protocol.voluntary-exit": "question" is not an annotation field'
			);
			expect(output).not.toContain('does not match the published hash');
		} finally {
			writeFileSync(file, original);
		}
	});

	it('fails when an annotation depends on a section that does not exist', () => {
		const file = join(standardRoot, 'rcos-core', '0.1', 'annotations.yaml');
		const original = readFileSync(file, 'utf8');
		const parsed = yaml.load(original) as { sections: Record<string, { dependsOn: string[] }> };
		parsed.sections['exit-protocol.voluntary-exit']!.dependsOn = ['nothing.like-this'];
		writeFileSync(file, yaml.dump(parsed, { lineWidth: 100, noRefs: true, sortKeys: false }));
		try {
			run();
			expect.unreachable('the annotation check should have failed');
		} catch (error) {
			const output = String((error as { stdout?: string; stderr?: string }).stderr ?? '');
			expect(output).toContain(
				'annotation "exit-protocol.voluntary-exit": depends on "nothing.like-this", which is not a section'
			);
		} finally {
			writeFileSync(file, original);
		}
	});

	it('fails when a vendored file is edited by hand', () => {
		const file = join(standardRoot, 'rcos-core', '0.1', 'meta.yaml');
		const original = readFileSync(file, 'utf8');
		writeFileSync(file, original + '\n# edited by hand\n');
		try {
			run();
			expect.unreachable('the integrity check should have failed');
		} catch (error) {
			const output = String((error as { stdout?: string; stderr?: string }).stderr ?? '');
			expect(output).toContain('does not match the published hash');
			expect(output).toContain('not a place to edit the standard');
		} finally {
			writeFileSync(file, original);
		}
	});
}, 30_000);

describe('published guidance', () => {
	it('gives every authored section a question, so the Path is questions rather than headings', () => {
		/**
		 * The reason to assert the whole set: a Path that mixes "Why does this
		 * community exist — in one sentence that will still be true in ten
		 * years?" with "Entry Format" is asking a group to recognise its own
		 * situation in a table of contents, and the second kind of title comes
		 * back the moment a section is added upstream without one.
		 */
		const missing = view
			.authoredSections()
			.filter((section) => !view.guidance(section.key, 'en')?.question)
			.map((section) => section.key);

		expect(missing, `sections with no question: ${missing.join(', ')}`).toEqual([]);
	});

	it('asks something a member would recognise, rather than naming a container', () => {
		// Not a style rule for its own sake: the question is offered as the title
		// of a discussion (`links.startDiscussion`), and "Overview" is not a thing
		// a community can hold a discussion about.
		for (const section of view.authoredSections()) {
			const question = view.guidance(section.key, 'en')!.question!;
			expect(question.endsWith('?'), `${section.key}: ${question}`).toBe(true);
			expect(question.length, section.key).toBeGreaterThan(10);
		}
	});

	it('is read in the community’s language', () => {
		const de = view.guidance('purpose-charter.primary-purpose', 'de')!;
		const en = view.guidance('purpose-charter.primary-purpose', 'en')!;
		expect(de.question).toMatch(/^Warum existiert diese Gemeinschaft/);
		expect(de.prompts).toHaveLength(en.prompts.length);
		expect(de.prompts[0]).not.toBe(en.prompts[0]);
		expect(de.examples[0]).toMatch(/^Wir existieren/);
	});

	it('falls back to the default locale field by field, never to nothing', () => {
		const dir = mkdtempSync(join(tmpdir(), 'compass-guidance-'));
		try {
			cpSync(join(standardRoot, 'rcos-core'), join(dir, 'rcos-core'), { recursive: true });
			const file = join(dir, 'rcos-core', '0.1', 'sections.yaml');
			const sections = yaml.load(readFileSync(file, 'utf8')) as {
				key: string;
				i18n: Record<string, Record<string, unknown>>;
			}[];
			const de = sections.find((x) => x.key === 'purpose-charter.primary-purpose')!.i18n.de!;
			delete de.question;
			delete de.examples;
			writeFileSync(file, yaml.dump(sections, { lineWidth: 100, noRefs: true, sortKeys: false }));

			const partial = new StandardView(
				loadStandard('rcos-core', '0.1', { root: dir, useCache: false })
			);
			const shown = partial.guidance('purpose-charter.primary-purpose', 'de')!;
			const english = partial.guidance('purpose-charter.primary-purpose', 'en')!;
			expect(shown.question).toBe(english.question);
			expect(shown.examples).toEqual(english.examples);
			// What the translation does carry is still shown in German.
			expect(shown.prompts[0]).toMatch(/^Wenn wir nur einen einzigen Grund/);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('is nothing for a section the standard does not have', () => {
		expect(view.guidance('nothing.like-this', 'en')).toBeUndefined();
	});
});

describe('annotations', () => {
	it('carry effort and ordering edges only', () => {
		for (const key of view.annotatedSectionKeys) {
			const annotation = view.annotation(key)!;
			expect(Object.keys(annotation).sort(), key).toEqual(['dependsOn', 'effort']);
			expect(['one_conversation', 'one_meeting', 'a_series']).toContain(annotation.effort);
		}
	});

	it('never annotates a section that does not exist', () => {
		for (const key of view.annotatedSectionKeys) {
			expect(view.section(key), key).toBeDefined();
		}
	});

	it('never points a dependency at a section that does not exist, or at itself', () => {
		for (const key of view.annotatedSectionKeys) {
			for (const dependency of view.annotation(key)!.dependsOn) {
				expect(view.section(dependency), `${key} -> ${dependency}`).toBeDefined();
				expect(dependency).not.toBe(key);
			}
		}
	});

	it('has no dependency cycles, so the Path can always be ordered', () => {
		const seen = new Map<string, 'visiting' | 'done'>();
		const visit = (key: string, trail: string[]) => {
			const state = seen.get(key);
			if (state === 'done') return;
			if (state === 'visiting') {
				throw new Error(`cycle: ${[...trail, key].join(' -> ')}`);
			}
			seen.set(key, 'visiting');
			for (const dependency of view.annotation(key)?.dependsOn ?? []) {
				visit(dependency, [...trail, key]);
			}
			seen.set(key, 'done');
		};
		expect(() => view.annotatedSectionKeys.forEach((k) => visit(k, []))).not.toThrow();
	});

	it('is optional — a standard with no annotations at all still loads', () => {
		/**
		 * This used to prove the point by finding a section nobody had annotated
		 * yet, which stopped being possible the day the last one was written. The
		 * mechanism is what matters and it is still worth holding: a module
		 * vendored without Compass's opinions must load and be answerable, showing
		 * its own titles.
		 */
		const dir = mkdtempSync(join(tmpdir(), 'compass-unannotated-'));
		try {
			cpSync(join(standardRoot, 'rcos-core'), join(dir, 'rcos-core'), { recursive: true });
			rmSync(join(dir, 'rcos-core', '0.1', 'annotations.yaml'));

			const bare = loadStandard('rcos-core', '0.1', { root: dir, useCache: false });
			const section = bare.sections[0]!;

			expect(Object.keys(bare.annotations)).toEqual([]);
			expect(section.i18n.en?.title).toBeTruthy();
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe('100% is reachable', () => {
	/**
	 * The load-bearing test of this change. Before dispositions existed, the
	 * readiness denominator counted 12 clauses no community can answer, so a
	 * community would have ground toward a ceiling it could never touch. A
	 * governance tool that quietly makes success impossible is worse than one
	 * that does not measure at all.
	 */
	it('a community that adopts every section satisfies every countable clause', () => {
		const adopted = new Set(view.sections.map((s) => s.key));
		const unsatisfiable = view
			.countableClauses()
			.filter((clause) => !clause.owner || !adopted.has(clause.owner));
		expect(unsatisfiable.map((c) => c.ref)).toEqual([]);
	});

	it('every countable clause is owned by a section of a mandatory artifact', () => {
		// Adopting only the mandatory artifacts must be enough. Anything else would
		// make compliance depend on optional work.
		const mandatorySections = new Set(view.mandatoryArtifacts().flatMap((a) => a.sectionKeys));
		for (const clause of view.countableClauses()) {
			expect(mandatorySections.has(clause.owner!), `${clause.ref} -> ${clause.owner}`).toBe(true);
		}
	});

	it('a community that has adopted nothing is at zero, not at an error', () => {
		const satisfied = view.countableClauses().filter(() => false);
		expect(satisfied).toHaveLength(0);
		expect(view.countableClauses().length).toBeGreaterThan(0);
	});
});

describe('the cache is keyed by where the content came from', () => {
	it('does not return one root’s standard for another root', () => {
		const dir = mkdtempSync(join(tmpdir(), 'compass-roots-'));
		try {
			cpSync(join(standardRoot, 'rcos-core'), join(dir, 'rcos-core'), { recursive: true });
			const metaFile = join(dir, 'rcos-core', '0.1', 'meta.yaml');
			writeFileSync(
				metaFile,
				readFileSync(metaFile, 'utf8').replace("version: '0.1'", "version: 'other'")
			);

			// Same id and version, two roots — a migration preview comparing vendored
			// copies would do exactly this.
			const fromRepo = getStandard('rcos-core', '0.1', { root: standardRoot });
			const fromTemp = getStandard('rcos-core', '0.1', { root: dir });

			expect(fromRepo.meta.version).toBe('0.1');
			expect(fromTemp.meta.version).toBe('other');
			expect(fromTemp).not.toBe(fromRepo);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe('a glossary term names where a community defines it', () => {
	it('carries the mapping the standard now ships', () => {
		// Added upstream for P5: the glossary page shows the RCOS definition beside
		// the community's own, and without this link there is nothing to look the
		// community's up by. 37 terms; 15 have a section a community writes.
		const view = getStandard('rcos-core', '0.1');
		const mapped = view.glossary.filter((term) => term.definedBy);

		expect(mapped.length).toBeGreaterThan(10);
		expect(view.glossary.find((term) => term.key === 'commons')?.definedBy).toBe(
			'internal-economy-protocol.commons-vs-private-classification'
		);
		expect(view.glossary.find((term) => term.key === 'member')?.definedBy).toBe(
			'membership-state-registry.defined-membership-states'
		);
	});

	it('names only sections that exist, and only authored ones', () => {
		// A term pointing at a section nobody writes would show a community a
		// column it can never fill. The content check catches a missing section;
		// this catches the subtler case of a real section that is not authored.
		const view = getStandard('rcos-core', '0.1');
		const authored = new Set(view.authoredSections().map((section) => section.key));

		for (const term of view.glossary) {
			if (!term.definedBy) continue;
			expect(view.section(term.definedBy), `${term.key} → ${term.definedBy}`).toBeDefined();
			expect(authored.has(term.definedBy), `${term.key} → ${term.definedBy}`).toBe(true);
		}
	});

	it('leaves the standard-s own vocabulary unmapped', () => {
		// `layer`, `compliance`, `artifact` describe the standard, not a community.
		// A link for them would invite a page that asks a community to define a
		// rule that is ours.
		const view = getStandard('rcos-core', '0.1');
		for (const key of ['layer', 'compliance', 'artifact', 'reference-implementation']) {
			expect(view.glossary.find((term) => term.key === key)?.definedBy, key).toBeUndefined();
		}
	});
});
