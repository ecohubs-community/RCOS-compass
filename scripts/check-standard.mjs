#!/usr/bin/env node
/**
 * Validates the vendored standard. This is the first check in CI because it is
 * the cheapest failure and the most likely: every number the product shows is
 * computed from this content.
 *
 * Four things are checked.
 *
 * 1. INTEGRITY — the vendored files still match the hashes published upstream.
 *    The copy is meant to be regenerated in the RCOS-website repository and
 *    copied here, never edited in place: a hand-edit would silently change what
 *    a community's decision records point at.
 *
 * 2. THE OWNERSHIP INVARIANT — every MUST clause is answerable exactly once, or
 *    is explicitly marked as not answerable at all. Without this, readiness is
 *    either double-counted or capped below 100% forever.
 *    docs/03-data-model.md §4, §7.
 *
 * 3. THE PUBLISHED GUIDANCE — every authored section has a question in the
 *    default locale, and no prompt or example is empty. A reader question names
 *    a real clause or spec section and has no empty text.
 *
 * 4. COMPASS'S ANNOTATIONS — standard/<id>/<version>/annotations.yaml, outside
 *    the manifest, holds effort and ordering edges that point at real sections.
 */
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';

const ROOT = new URL('..', import.meta.url).pathname;
const STANDARD_DIR = join(ROOT, 'standard');
const MANIFEST = join(STANDARD_DIR, 'upstream-manifest.json');

const problems = [];
const note = (message) => problems.push(message);

// --- 1. Integrity ----------------------------------------------------------

if (!existsSync(MANIFEST)) {
	note('standard/upstream-manifest.json is missing — the vendored copy has no provenance.');
} else {
	const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
	for (const [relative, expected] of Object.entries(manifest.files ?? {})) {
		const file = join(STANDARD_DIR, relative);
		if (!existsSync(file)) {
			note(`${relative}: listed in the manifest but not vendored.`);
			continue;
		}
		const actual = createHash('sha256').update(readFileSync(file)).digest('hex');
		if (actual !== expected.sha256) {
			note(
				`${relative}: content does not match the published hash.\n` +
					'      Regenerate it in the RCOS-website repository and copy it here;\n' +
					'      the vendored copy is not a place to edit the standard.'
			);
		}
	}
}

// --- 2. The ownership invariant --------------------------------------------

const load = (id, version, name) =>
	yaml.load(readFileSync(join(STANDARD_DIR, id, version, `${name}.yaml`), 'utf8'));

const manifest = existsSync(MANIFEST)
	? JSON.parse(readFileSync(MANIFEST, 'utf8'))
	: { standards: [] };

for (const { id, version } of manifest.standards ?? []) {
	const clauses = load(id, version, 'clauses');
	const sections = load(id, version, 'sections');
	const artifacts = load(id, version, 'artifacts');

	const glossary = load(id, version, 'glossary');
	const sectionKeys = new Set(sections.map((s) => s.key));

	/**
	 * A glossary term may name the section a community defines it in. The link
	 * is authored upstream and cannot be extracted, so a typo in it would show
	 * as an empty column on the glossary page rather than as an error — which
	 * is exactly the failure the mapping exists to prevent.
	 */
	for (const term of glossary) {
		if (term.definedBy && !sectionKeys.has(term.definedBy)) {
			note(
				`${id}@${version} glossary "${term.key}": names section "${term.definedBy}", which does not exist.`
			);
		}
	}
	const mandatoryArtifacts = new Set(artifacts.filter((a) => a.mandatory).map((a) => a.key));

	const ownerCount = new Map();
	for (const clause of clauses) {
		if (clause.owner) ownerCount.set(clause.ref, (ownerCount.get(clause.ref) ?? 0) + 1);
	}

	for (const clause of clauses) {
		const where = `${id}@${version} ${clause.ref}`;

		if (
			!['defined_by_section', 'satisfied_by_platform', 'not_a_definition'].includes(
				clause.disposition
			)
		) {
			note(`${where}: unknown disposition "${clause.disposition}".`);
			continue;
		}

		if (clause.disposition === 'defined_by_section') {
			if (!clause.owner) {
				if (clause.normativity === 'MUST') {
					note(`${where} (MUST): no owning section, and no disposition explaining why.`);
				}
				continue;
			}
			if (!sectionKeys.has(clause.owner)) {
				note(`${where}: owner "${clause.owner}" is not a section.`);
			}
			// A MUST owned by an optional artifact would put compliance out of reach
			// for a community that legitimately skips that artifact.
			const artifact = clause.owner.split('.')[0];
			if (clause.normativity === 'MUST' && !mandatoryArtifacts.has(artifact)) {
				note(
					`${where} (MUST): owned by "${clause.owner}", whose artifact is not mandatory — ` +
						'compliance would be unreachable for a community that skips it.'
				);
			}
		} else if (clause.owner) {
			note(`${where}: disposition is "${clause.disposition}" but it still has an owner.`);
		}
	}

	// Every section says what it is. A section with no disposition would be
	// treated as something a community writes, which is how a Ratification Record
	// ends up in a queue of things to decide.
	const SECTION_DISPOSITIONS = ['authored', 'filled_from_decision', 'derived', 'instance_record'];
	for (const section of sections) {
		const where = `${id}@${version} ${section.key}`;
		if (!SECTION_DISPOSITIONS.includes(section.disposition)) {
			note(`${where}: unknown section disposition "${section.disposition}".`);
			continue;
		}
		// A clause cannot be answered by text nobody is ever asked to write.
		if ((section.ownsClauses ?? []).length > 0 && section.disposition !== 'authored') {
			note(
				`${where}: disposition "${section.disposition}" but it owns ` +
					`${section.ownsClauses.length} clause(s) — only an authored section can answer one.`
			);
		}
		// Optional means "written if the community wants to, never counted". Only
		// an authored section can be that, and skipping it must never leave a MUST
		// clause unanswered — or the claim could be made with an obligation open.
		if (typeof section.optional !== 'boolean') {
			note(`${where}: "optional" must be true or false.`);
		} else if (section.optional) {
			if (section.disposition !== 'authored') {
				note(`${where}: optional, but "${section.disposition}" — only an authored section can be.`);
			}
			const musts = (section.ownsClauses ?? []).filter(
				(ref) => clauses.find((c) => String(c.ref) === String(ref))?.normativity === 'MUST'
			);
			if (musts.length > 0) {
				note(`${where}: optional, but it owns MUST clause(s) ${musts.join(', ')}.`);
			}
		}
	}

	// Every mandatory artifact must have something a community can actually
	// write, or completing it would be a no-op that nonetheless reads as work.
	for (const artifact of artifacts.filter((a) => a.mandatory)) {
		const required = sections.filter(
			(s) => s.artifact === artifact.key && s.disposition === 'authored' && !s.optional
		);
		if (required.length === 0) {
			note(`${id}@${version} ${artifact.key}: mandatory, but no required section is authored.`);
		}
	}

	// Every section that claims to own a clause must be believed by that clause.
	for (const section of sections) {
		for (const ref of section.ownsClauses ?? []) {
			const clause = clauses.find((c) => c.ref === ref);
			if (!clause) {
				note(`${id}@${version} ${section.key}: owns "${ref}", which is not a clause.`);
			} else if (clause.owner !== section.key) {
				note(
					`${id}@${version} ${section.key}: claims to own ${ref}, but the clause names ` +
						`"${clause.owner}".`
				);
			}
		}
	}

	// --- 3. The published guidance ------------------------------------------
	//
	// Every authored section needs a question: without one the Path shows a
	// template heading ("Entry Format") where a community has to recognise its
	// own situation. RCOS publishes the question, its prompts and its examples
	// with each section, per locale; upstream checks that a question covers what
	// its section owns, and this checks what Compass relies on — a question in
	// the default locale for every authored section, and no empty entry that
	// would render as an empty bullet a member is asked to answer.
	const defaultLocale = load(id, version, 'meta').defaultLocale;
	for (const section of sections) {
		const where = `${id}@${version} ${section.key}`;
		const question = section.i18n?.[defaultLocale]?.question;
		if (
			section.disposition === 'authored' &&
			(typeof question !== 'string' || question.trim().length === 0)
		) {
			note(`${where}: authored, but has no question in "${defaultLocale}".`);
		}
		for (const [locale, text] of Object.entries(section.i18n ?? {})) {
			for (const field of ['prompts', 'examples']) {
				const value = text?.[field];
				if (value === undefined) continue;
				if (
					!Array.isArray(value) ||
					value.some((entry) => typeof entry !== 'string' || entry.trim().length === 0)
				) {
					note(`${where} (${locale}): ${field} must be a list of non-empty text.`);
				}
			}
		}
	}

	// The reader questions, shown beside the clause each one names. A `ref` to
	// nothing would hide a question without an error, and an empty text would
	// render as a question nobody answered.
	const isText = (value) => typeof value === 'string' && value.trim().length > 0;
	const specSections = existsSync(join(STANDARD_DIR, id, version, 'specSections.yaml'))
		? (load(id, version, 'specSections') ?? [])
		: [];
	const refs = new Set([...clauses, ...specSections].map((entry) => String(entry.ref)));
	for (const spec of specSections) {
		for (const [locale, text] of Object.entries(spec.i18n ?? {})) {
			for (const question of text?.questions ?? []) {
				const where = `${id}@${version} ${spec.ref} question "${question.id}" (${locale})`;
				for (const field of ['id', 'question', 'answer']) {
					if (!isText(question[field])) note(`${where}: ${field} is empty.`);
				}
				if (question.ref != null && !refs.has(String(question.ref))) {
					note(`${where}: "${question.ref}" is neither a clause nor a spec section.`);
				}
				for (const field of ['good', 'bad']) {
					const value = question[field];
					if (value !== undefined && !(Array.isArray(value) && value.every(isText))) {
						note(`${where}: ${field} must be a list of non-empty text.`);
					}
				}
			}
		}
	}

	// --- 4. Compass's annotations -------------------------------------------
	//
	// Effort and ordering edges only — the tool's opinion about planning. A
	// broken annotation is worse than none: a Path item pointing at a section
	// that does not exist, or an ordering edge into nothing. And a question
	// written here would never be shown, so it is refused rather than ignored.
	const annotationsFile = join(STANDARD_DIR, id, version, 'annotations.yaml');
	const annotations = existsSync(annotationsFile)
		? ((yaml.load(readFileSync(annotationsFile, 'utf8')) ?? {}).sections ?? {})
		: {};
	{
		const efforts = new Set(['one_conversation', 'one_meeting', 'a_series']);
		const fields = new Set(['effort', 'dependsOn']);
		for (const [key, annotation] of Object.entries(annotations)) {
			if (!sectionKeys.has(key)) {
				note(`${id}@${version} annotation "${key}": not a section.`);
				continue;
			}
			for (const field of Object.keys(annotation ?? {})) {
				if (!fields.has(field)) {
					note(
						`${id}@${version} annotation "${key}": "${field}" is not an annotation field — ` +
							'questions, prompts and examples are published upstream in sections.yaml.'
					);
				}
			}
			if (!efforts.has(annotation?.effort)) {
				note(`${id}@${version} annotation "${key}": unknown effort "${annotation?.effort}".`);
			}
			for (const dependency of annotation?.dependsOn ?? []) {
				if (!sectionKeys.has(dependency)) {
					note(
						`${id}@${version} annotation "${key}": depends on "${dependency}", which is not a section.`
					);
				}
				if (dependency === key) {
					note(`${id}@${version} annotation "${key}": depends on itself.`);
				}
			}
		}
	}

	const countable = clauses.filter(
		(c) => c.normativity === 'MUST' && c.disposition === 'defined_by_section'
	);
	console.log(
		'%s@%s  %d clauses · %d MUST · %d countable · %d artifacts (%d mandatory) · %d sections',
		id,
		version,
		clauses.length,
		clauses.filter((c) => c.normativity === 'MUST').length,
		countable.length,
		artifacts.length,
		mandatoryArtifacts.size,
		sections.length
	);
}

if (problems.length > 0) {
	console.error('\n%d problem(s) in the vendored standard:\n', problems.length);
	for (const problem of problems) console.error('  - ' + problem);
	process.exit(1);
}
