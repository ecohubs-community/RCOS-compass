import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';
import type {
	Annotation,
	Artifact,
	Clause,
	GlossaryTerm,
	Locale,
	Localised,
	PublishedQuestion,
	ReaderQuestion,
	Section,
	SectionGuidance,
	SpecSection,
	Standard,
	StandardId,
	StandardMeta,
	Version
} from './types.js';

export * from './types.js';

/**
 * Loads a standard from the vendored copy on disk.
 *
 * Vendored rather than fetched: a self-hosted instance works offline, CI needs no
 * network, and the exact bytes a community's decision records point at stay
 * reproducible. `scripts/check-standard.mjs` verifies the copy against the
 * upstream hashes.
 *
 * Addressed by `(standard_id, version)` throughout. Only core 0.1 exists today,
 * and nothing here assumes that — modules and a future core version should need
 * content and screens, not a migration.
 */

const DEFAULT_ROOT = 'standard';

export class MissingContentError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'MissingContentError';
	}
}

export class UnknownStandardError extends Error {
	constructor(id: StandardId, version: Version, cause?: unknown) {
		super(
			`No content for standard "${id}" version "${version}". ` +
				`Expected it under ${DEFAULT_ROOT}/${id}/${version}/.`
		);
		this.name = 'UnknownStandardError';
		this.cause = cause;
	}
}

const cache = new Map<string, Standard>();

/**
 * The root is part of the identity: the same id and version can legitimately be
 * loaded from two places — a migration preview comparing vendored copies, a test
 * fixture beside the real one — and returning whichever was cached first would
 * hand back the wrong standard with no error.
 */
const cacheKey = (id: StandardId, version: Version, root: string) => `${root}::${id}@${version}`;

function readYaml<T>(root: string, id: StandardId, version: Version, name: string): T {
	const file = join(root, id, version, `${name}.yaml`);
	return yaml.load(readFileSync(file, 'utf8')) as T;
}

/** Annotations are Compass's own and optional; a standard without them loads. */
function readAnnotations(
	root: string,
	id: StandardId,
	version: Version
): Record<string, Annotation> {
	const file = join(root, id, version, 'annotations.yaml');
	if (!existsSync(file)) return {};
	const parsed = yaml.load(readFileSync(file, 'utf8')) as { sections?: Record<string, Annotation> };
	return parsed?.sections ?? {};
}

/** Explanations beside the standard, so a standard without them loads too. */
function readSpecSections(root: string, id: StandardId, version: Version): SpecSection[] {
	if (!existsSync(join(root, id, version, 'specSections.yaml'))) return [];
	return readYaml<SpecSection[]>(root, id, version, 'specSections') ?? [];
}

export function loadStandard(
	id: StandardId,
	version: Version,
	{ root = DEFAULT_ROOT, useCache = true } = {}
): Standard {
	const key = cacheKey(id, version, root);
	if (useCache) {
		const hit = cache.get(key);
		if (hit) return hit;
	}

	let standard: Standard;
	try {
		standard = {
			meta: readYaml<StandardMeta>(root, id, version, 'meta'),
			clauses: readYaml<Clause[]>(root, id, version, 'clauses'),
			sections: readYaml<Section[]>(root, id, version, 'sections'),
			artifacts: readYaml<Artifact[]>(root, id, version, 'artifacts'),
			glossary: readYaml<GlossaryTerm[]>(root, id, version, 'glossary'),
			specSections: readSpecSections(root, id, version),
			annotations: readAnnotations(root, id, version)
		};
	} catch (error) {
		throw new UnknownStandardError(id, version, error);
	}

	if (useCache) cache.set(key, standard);
	return standard;
}

/** Test seam; application code never calls this. */
export function clearStandardCache(): void {
	cache.clear();
}

// ---------------------------------------------------------------------------
// Accessors
// ---------------------------------------------------------------------------

/**
 * A queryable view over one standard. Indexes are built once per standard and
 * reused, so a page that resolves fifty clauses does fifty map lookups.
 */
export class StandardView {
	readonly meta: StandardMeta;
	readonly #clausesByKey = new Map<string, Clause>();
	readonly #clausesByRef = new Map<string, Clause>();
	readonly #sectionsByKey = new Map<string, Section>();
	readonly #artifacts: readonly Artifact[];
	readonly #artifactsByKey = new Map<string, Artifact>();
	readonly #glossaryByKey = new Map<string, GlossaryTerm>();
	readonly #questionsByRef = new Map<string, { spec: SpecSection; published: PublishedQuestion }[]>();

	constructor(private readonly standard: Standard) {
		this.meta = standard.meta;
		// A copy: the loaded standard is cached and shared.
		this.#artifacts = [...standard.artifacts].sort(
			(a, b) => (a.layer ?? Infinity) - (b.layer ?? Infinity) || a.order - b.order
		);
		for (const clause of standard.clauses) {
			this.#clausesByKey.set(clause.key, clause);
			this.#clausesByRef.set(clause.ref, clause);
		}
		for (const section of standard.sections) this.#sectionsByKey.set(section.key, section);
		for (const artifact of standard.artifacts) this.#artifactsByKey.set(artifact.key, artifact);
		for (const term of standard.glossary) this.#glossaryByKey.set(term.key, term);
		for (const spec of standard.specSections) {
			for (const published of spec.i18n[standard.meta.defaultLocale]?.questions ?? []) {
				if (!published.ref) continue;
				const same = this.#questionsByRef.get(published.ref) ?? [];
				this.#questionsByRef.set(published.ref, [...same, { spec, published }]);
			}
		}
	}

	get clauses(): readonly Clause[] {
		return this.standard.clauses;
	}
	get sections(): readonly Section[] {
		return this.standard.sections;
	}
	/**
	 * By layer, then in the order the standard publishes — the order a community
	 * uses them in. The vendored file is alphabetical, so every list of artifacts
	 * reads this rather than sorting for itself.
	 */
	get artifacts(): readonly Artifact[] {
		return this.#artifacts;
	}
	get glossary(): readonly GlossaryTerm[] {
		return this.standard.glossary;
	}

	/** Compass's effort tag and ordering edges for a section. */
	annotation(sectionKey: string): Annotation | undefined {
		return this.standard.annotations[sectionKey];
	}

	get annotatedSectionKeys(): string[] {
		return Object.keys(this.standard.annotations);
	}

	clause(key: string): Clause | undefined {
		return this.#clausesByKey.get(key);
	}
	clauseByRef(ref: string): Clause | undefined {
		return this.#clausesByRef.get(ref);
	}
	section(key: string): Section | undefined {
		return this.#sectionsByKey.get(key);
	}
	artifact(key: string): Artifact | undefined {
		return this.#artifactsByKey.get(key);
	}
	term(key: string): GlossaryTerm | undefined {
		return this.#glossaryByKey.get(key);
	}

	sectionsOf(artifactKey: string): Section[] {
		const artifact = this.#artifactsByKey.get(artifactKey);
		if (!artifact) return [];
		return artifact.sectionKeys
			.map((key) => this.#sectionsByKey.get(key))
			.filter((s): s is Section => Boolean(s));
	}

	/**
	 * The clauses a community's readiness is measured against: MUST, and
	 * answerable by a community.
	 *
	 * docs/03-data-model.md §7. SHOULD and MAY are reported separately and never
	 * enter the percentage — otherwise answering optional things would raise it,
	 * which is the incentive RCOS exists to remove.
	 */
	countableClauses(): Clause[] {
		return this.standard.clauses.filter(
			(c) => c.normativity === 'MUST' && c.disposition === 'defined_by_section'
		);
	}

	countableClausesInLayer(layer: number): Clause[] {
		return this.countableClauses().filter((c) => c.layer === layer);
	}

	mandatoryArtifacts(): Artifact[] {
		return this.#artifacts.filter((a) => a.mandatory);
	}

	/**
	 * The sections a community actually writes.
	 *
	 * This is the denominator of artifact completeness (docs/03-data-model.md
	 * §3b). The others are filled by the platform, generated, or written once per
	 * event — counting them would put 25 pieces of busywork between a community
	 * and compliance, most of them Ratification Records the tool already holds.
	 */
	authoredSections(): Section[] {
		return this.standard.sections.filter((s) => s.disposition === 'authored');
	}

	/** The authored sections of one artifact, in document order. */
	authoredSectionsOf(artifactKey: string): Section[] {
		return this.sectionsOf(artifactKey).filter((s) => s.disposition === 'authored');
	}

	/**
	 * The authored sections the standard requires — everything a community can
	 * write except the optional ones.
	 *
	 * Completeness, the claim, the self-audit and the Path read this, not
	 * `authoredSections`: counting a section RCOS-Core does not ask for would make
	 * a community write "none" to satisfy the tool rather than the standard.
	 * Writing, discussing, rendering and publishing still read `authoredSections`,
	 * because an optional section is written like any other.
	 */
	requiredSections(): Section[] {
		return this.authoredSections().filter((s) => !s.optional);
	}

	/** The required sections of one artifact, in document order. */
	requiredSectionsOf(artifactKey: string): Section[] {
		return this.authoredSectionsOf(artifactKey).filter((s) => !s.optional);
	}

	/**
	 * The Ratification Records, which the platform fills from the decision that
	 * adopted each artifact. Exposed so the freeze path can find them by artifact
	 * rather than by matching on a key suffix.
	 */
	sectionsFilledFromDecision(artifactKey: string): Section[] {
		return this.sectionsOf(artifactKey).filter((s) => s.disposition === 'filled_from_decision');
	}

	/** Every number the product shows is derived here, never hard-coded. */
	counts() {
		const clauses = this.standard.clauses;
		return {
			clauses: clauses.length,
			must: clauses.filter((c) => c.normativity === 'MUST').length,
			countable: this.countableClauses().length,
			should: clauses.filter((c) => c.normativity === 'SHOULD').length,
			may: clauses.filter((c) => c.normativity === 'MAY').length,
			satisfiedByPlatform: clauses.filter((c) => c.disposition === 'satisfied_by_platform').length,
			notADefinition: clauses.filter((c) => c.disposition === 'not_a_definition').length,
			artifacts: this.standard.artifacts.length,
			mandatoryArtifacts: this.mandatoryArtifacts().length,
			sections: this.standard.sections.length,
			authoredSections: this.authoredSections().length,
			requiredSections: this.requiredSections().length,
			glossary: this.standard.glossary.length
		};
	}

	/**
	 * Resolves localised content, falling back to the default locale and saying
	 * so. A missing translation must never render empty — a blank clause reads as
	 * a broken app, and a fallback that hides itself is worse.
	 */
	localise<T>(i18n: Record<Locale, T>, locale: Locale): Localised<T> {
		const wanted = i18n[locale];
		if (wanted !== undefined && wanted !== null) {
			return { value: wanted, locale, isFallback: false };
		}

		const fallbackLocale = this.meta.defaultLocale;
		const fallback = i18n[fallbackLocale];
		if (fallback === undefined || fallback === null) {
			// Rendering an empty clause reads as a broken app and hides a content
			// bug. Fail where it can be traced instead.
			throw new MissingContentError(
				`No content in "${locale}" or the default locale "${fallbackLocale}".`
			);
		}

		return { value: fallback, locale: fallbackLocale, isFallback: locale !== fallbackLocale };
	}

	clauseText(clause: Clause, locale: Locale): Localised<string> {
		return this.localise(clause.i18n, locale);
	}

	/**
	 * What readers ask about a clause, in the community's language.
	 *
	 * Falls back to the default locale as a whole question: an answer in one
	 * language under a question in another helps nobody.
	 */
	readerQuestions(
		ref: string,
		locale: Locale
	): ReaderQuestion[] {
		return (this.#questionsByRef.get(ref) ?? []).map(({ spec, published }) => {
			const translated = spec.i18n[locale]?.questions?.find((q) => q.id === published.id);
			const { id, question, answer, good = [], bad = [] } = translated ?? published;
			return { id, ref, question, answer, good, bad };
		});
	}

	/**
	 * The question, sub-questions and examples RCOS publishes for a section, in
	 * the community's language.
	 *
	 * Each field falls back to the default locale on its own rather than with
	 * the whole entry, as `localise` does: a translation can carry its title and
	 * not yet its guidance, and an English question beats a German heading where
	 * a question belongs. Undefined only for a section the standard does not
	 * have.
	 */
	guidance(sectionKey: string, locale: Locale): SectionGuidance | undefined {
		const section = this.#sectionsByKey.get(sectionKey);
		if (!section) return undefined;
		const wanted = section.i18n[locale];
		const fallback = section.i18n[this.meta.defaultLocale];
		const question = [wanted?.question, fallback?.question].find(
			(text): text is string => typeof text === 'string' && text.trim().length > 0
		);
		const list = (field: 'prompts' | 'examples') =>
			[wanted?.[field], fallback?.[field]].find((entries) => (entries?.length ?? 0) > 0) ?? [];
		return { question: question ?? null, prompts: list('prompts'), examples: list('examples') };
	}
}

const views = new Map<string, StandardView>();

export function getStandard(
	id: StandardId,
	version: Version,
	options?: { root?: string }
): StandardView {
	const root = options?.root ?? DEFAULT_ROOT;
	const key = cacheKey(id, version, root);
	let view = views.get(key);
	if (!view) {
		view = new StandardView(loadStandard(id, version, { ...options, root }));
		views.set(key, view);
	}
	return view;
}

export function clearStandardViews(): void {
	views.clear();
	cache.clear();
}
