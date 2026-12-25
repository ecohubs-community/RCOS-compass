/**
 * RCOS as data. docs/09-standards-versions-modules.md.
 *
 * The shapes here mirror the YAML published by the RCOS-website repository. They
 * are deliberately not the database schema: a standard is shared, read-only
 * content, and a community's answers reference it by key.
 */

export type StandardId = string;
export type Version = string;
export type Locale = string;

export type Normativity = 'MUST' | 'SHOULD' | 'MAY' | 'INFORMATIVE';

/**
 * Why a clause exists in the count, or does not.
 *
 * `satisfied_by_platform` and `not_a_definition` are excluded from every
 * readiness denominator. Counting them would put a ceiling on readiness that no
 * community could ever reach — there is no text anyone could write that would
 * satisfy "Layer 2 artifacts MUST be versioned".
 */
export type Disposition = 'defined_by_section' | 'satisfied_by_platform' | 'not_a_definition';

export type Clause = {
	/** Document section number, exactly as published: `3.3.2`. */
	ref: string;
	/** Stable across renumbering; foreign keys point here, never at `ref`. */
	key: string;
	layer: number;
	specSection: { ref: string; title: string } | null;
	normativity: Normativity;
	disposition: Disposition;
	dispositionNote?: string | null;
	/** The one section that answers this clause. Null unless `defined_by_section`. */
	owner: string | null;
	/** Every section that cites it, owner included. Cross-references, for display. */
	referencedBy: string[];
	i18n: Record<Locale, string>;
};

/**
 * What a section *is*, as distinct from what it says. docs/12 §"An open question".
 *
 * Most sections are written by the community, and those are the only ones an
 * artifact's completeness may depend on. The rest exist in the template for
 * other reasons, and asking a community to fill them in would be 25 pieces of
 * busywork standing between them and compliance:
 *
 *  - `filled_from_decision` — every Ratification Record. Compass already holds
 *    one: the decision that adopted the artifact, with its mechanism and tally
 *    recorded at freeze time. Writing it a second time by hand is a chance for
 *    the two to disagree.
 *  - `derived` — a view over other sections (the Role Registry's summary table),
 *    generated so it cannot fall out of step with what it summarises.
 *  - `instance_record` — the *shape* of an entry that recurs, shown in the
 *    template as a specimen, or a signature block. One is written per event or
 *    person, not one per community.
 */
export type SectionDisposition =
	| 'authored'
	| 'filled_from_decision'
	| 'derived'
	| 'instance_record';

export type Section = {
	key: string;
	artifact: string;
	order: number;
	clauseRefs: string[];
	/** Refs this section owns. Derived upstream; the invariant is checked here too. */
	ownsClauses: string[];
	disposition: SectionDisposition;
	dispositionNote?: string | null;
	/**
	 * An authored section RCOS-Core does not require (the Purpose Charter's
	 * Non-Goals). A community may write it; it never counts toward completeness,
	 * never blocks the claim and never appears on the Path. Upstream refuses an
	 * optional section that owns a MUST clause, and check:standard does too.
	 */
	optional: boolean;
	i18n: Record<
		Locale,
		{
			title: string;
			whyItMatters: string | null;
			whatToDefine: string | null;
			placeholders: string[];
		} & Partial<GuidanceFields>
	>;
};

/**
 * The guidance RCOS publishes beside a section, per locale: the plain-language
 * question the Path shows, the sub-questions a proposal should answer, and
 * example answers. Guidance, not normative text — the clauses are the
 * requirement. Optional in the data: upstream gives one to every authored
 * section, and `pnpm check:standard` holds it to that for the default locale.
 */
export type GuidanceFields = {
	/** The plain-language form of the section. A member should recognise their situation in it. */
	question: string;
	/** Sub-questions. Prompting only: they never become Path items of their own. */
	prompts: string[];
	/** Full-sentence example answers — never recommendations. */
	examples: string[];
};

/** One section's guidance in one locale, each field falling back to the default locale. */
export type SectionGuidance = {
	question: string | null;
	prompts: string[];
	examples: string[];
};

export type Artifact = {
	key: string;
	sourceId: string | null;
	layer: number | null;
	order: number;
	mandatory: boolean;
	sectionKeys: string[];
	i18n: Record<Locale, { title: string | null; summary: string | null }>;
};

export type GlossaryTerm = {
	key: string;
	i18n: Record<Locale, { term: string; definition: string }>;
	/**
	 * The section a community writes its own answer to this term in, where one
	 * exists. Absent for the terms that describe the standard rather than the
	 * community — `layer`, `compliance`, `artifact` — which is most of them, and
	 * is the correct answer rather than a gap.
	 */
	definedBy?: string;
};

/**
 * A question readers ask about a clause, and RCOS's answer in plain words.
 * An explanation, not normative text. Where RCOS gives examples, `good` meet the
 * rule and `bad` do not, each saying why.
 */
export type PublishedQuestion = {
	/** Unique within its spec section, and the same in every locale. */
	id: string;
	question: string;
	answer: string;
	good?: string[];
	bad?: string[];
	/** The clause it explains; for a few, a whole spec section or nothing (null). */
	ref?: string | null;
};

/** One reader question about a clause, in one language, its examples possibly empty. */
export type ReaderQuestion = {
	id: string;
	ref: string;
	question: string;
	answer: string;
	good: string[];
	bad: string[];
};

/** One numbered section of the specification itself, not of a template. */
export type SpecSection = {
	ref: string;
	layer: number;
	i18n: Record<Locale, { title: string; inShort?: string; questions?: PublishedQuestion[] }>;
};

export type StandardMeta = {
	standard: StandardId;
	version: Version;
	generated: string;
	licence: string;
	attribution: string;
	source: string;
	defaultLocale: Locale;
	locales: Locale[];
	layers: { n: number; name: string }[];
	counts: Record<string, number>;
};

/**
 * Compass's own annotation of a section. Not part of the standard: the effort
 * estimate and the ordering edges are this tool's opinion about planning, and
 * they are optional — a section without one still loads and is still
 * answerable. The question and its guidance used to live here too; RCOS now
 * publishes them with the section (`GuidanceFields`).
 */
export type Effort = 'one_conversation' | 'one_meeting' | 'a_series';

export type Annotation = {
	effort: Effort;
	dependsOn: string[];
};

export type Standard = {
	meta: StandardMeta;
	clauses: Clause[];
	sections: Section[];
	artifacts: Artifact[];
	glossary: GlossaryTerm[];
	/** Empty for a standard that publishes no `specSections.yaml`. */
	specSections: SpecSection[];
	annotations: Record<string, Annotation>;
};

/** A localised string plus whether it fell back to the default locale. */
export type Localised<T> = { value: T; locale: Locale; isFallback: boolean };
