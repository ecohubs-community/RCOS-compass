/**
 * Help copy, defined once. docs/02-component-guidelines.md §5a.
 *
 * Everything a first-time member would not guess carries a `?`. The copy lives
 * here rather than at call sites so the same term is explained the same way
 * everywhere, and so a writer can review the whole vocabulary in one file.
 *
 * An entry is what it is and why it exists, in one sentence each. It is never an
 * apology for a confusing label — fix the label instead.
 */
import * as m from '#lib/paraglide/messages.js';

export type HelpEntry = {
	title: string;
	/** What it is. One sentence. */
	what: string;
	/** Why it exists. One sentence. */
	why: string;
};

/**
 * An entry whose words live in the message registry, so it is translated like
 * any other string (docs/02 §5a). Getters, not values: a value would be read
 * once, at import, in whatever locale happened to be active then — the server
 * renders for many people in many languages from one module.
 *
 * The older entries below are still English literals; moving them is its own
 * piece of work. New entries go through here.
 */
function translated(title: () => string, what: () => string, why: () => string): HelpEntry {
	return {
		get title() {
			return title();
		},
		get what() {
			return what();
		},
		get why() {
			return why();
		}
	};
}

/**
 * The freeze form's fields: what to fill in (`what`) and what the field is for
 * (`why`). `openspec/changes/discussion-panel-and-freeze-summary` D6.
 */
export const FREEZE_HELP = {
	freeze_title: translated(
		m.help_freeze_title_title,
		m.help_freeze_title_what,
		m.help_freeze_title_why
	),
	freeze_type: translated(
		m.help_freeze_type_title,
		m.help_freeze_type_what,
		m.help_freeze_type_why
	),
	freeze_mechanism: translated(
		m.help_freeze_mechanism_title,
		m.help_freeze_mechanism_what,
		m.help_freeze_mechanism_why
	),
	freeze_threshold: translated(
		m.help_freeze_threshold_title,
		m.help_freeze_threshold_what,
		m.help_freeze_threshold_why
	),
	freeze_present: translated(
		m.help_freeze_present_title,
		m.help_freeze_present_what,
		m.help_freeze_present_why
	),
	freeze_in_favour: translated(
		m.help_freeze_in_favour_title,
		m.help_freeze_in_favour_what,
		m.help_freeze_in_favour_why
	),
	/**
	 * The one with consequences. Written from `services/attribution.ts`: outward,
	 * an attendee is named only when the community's `publish_names_policy` is
	 * `named_with_consent` *and* that attendee consented; everyone else is a
	 * count. The policy defaults to counts only.
	 */
	freeze_attendees: translated(
		m.help_freeze_attendees_title,
		m.help_freeze_attendees_what,
		m.help_freeze_attendees_why
	),
	freeze_answers: translated(
		m.help_freeze_answers_title,
		m.help_freeze_answers_what,
		m.help_freeze_answers_why
	),
	freeze_target: translated(
		m.help_freeze_target_title,
		m.help_freeze_target_what,
		m.help_freeze_target_why
	),
	freeze_review: translated(
		m.help_freeze_review_title,
		m.help_freeze_review_what,
		m.help_freeze_review_why
	),
	freeze_rationale: translated(
		m.help_freeze_rationale_title,
		m.help_freeze_rationale_what,
		m.help_freeze_rationale_why
	)
} satisfies Record<string, HelpEntry>;

export const HELP: Record<string, HelpEntry> = {
	...FREEZE_HELP,
	readiness: {
		title: 'Readiness',
		what: 'How many of the standard’s required clauses your community has answered, per layer and overall.',
		why: 'It is a measure of progress for you, not a claim to anyone else — compliance is a separate, yes-or-no statement.'
	},
	compliance: {
		title: 'Compliance',
		what: 'Whether your community meets every mandatory requirement of RCOS-Core. It is yes or no, never a percentage.',
		why: 'The standard defines compliance as binary. A percentage published as a compliance claim would make the word meaningless.'
	},
	definition: {
		title: 'Definition',
		what: 'What your community has decided about one section of the standard, in your own words.',
		why: 'The adopted version is the rule that governs — not a draft, and not a proposal.'
	},
	proposal: {
		title: 'Proposal',
		what: 'A suggested change to a definition, living inside a discussion.',
		why: 'Separating the suggestion from the rule is what lets a group argue about wording without anything changing yet.'
	},
	'layer-checks': {
		title: 'Layer checks',
		what: 'Whether this layer’s adopted artifacts are what the standard says every artifact must be — complete, versioned, readable by every member, adopted through a recorded decision, clear, kept up to date — worked out from what Compass records.',
		why: 'Nobody writes an answer to these rules, so nothing else on the screen would show them. Most inform. Compliance follows three: every mandatory artifact complete, nothing provisional, and nothing in Layers 0–2 hidden from members.'
	},
	requirement: {
		title: 'The requirement',
		what: 'The RCOS text this section answers, quoted exactly: each clause with its number and whether it is a MUST, MAY or for information.',
		why: 'A question is only a plain-language way in. What gets decided has to satisfy these words, so they are one click away wherever the question is.'
	},
	consent: {
		title: 'Consent',
		what: 'Consent means “I can live with it”, not “I like it best”. Abstaining is recorded and blocks nothing; an objection says why it cannot be lived with.',
		why: 'A group rarely has one favourite, but it can usually find something nobody has a reasoned objection to — and the reasons are what improve the next version.'
	},
	decision: {
		title: 'Decision',
		what: 'The permanent record of the act that adopted a version: who, by what mechanism, at what threshold, when, and why.',
		why: 'A rule with no record of how it was made is exactly the implicit power the standard exists to prevent.'
	},
	adopted: {
		title: 'Adopted',
		what: 'A named person has frozen one specific version through a recorded decision.',
		why: 'Nothing else adopts — not writing it, not everyone agreeing in a thread, not a consent round closing. Someone has to be accountable for the record.'
	},
	provisional: {
		title: 'Provisional',
		what: 'Adopted under your interim rule, before your Decision Matrix existed.',
		why: 'It counts as real work and shows in your readiness, but it cannot support a compliance claim until it is ratified through your proper decision path.'
	},
	ai_drafted: {
		title: 'AI-drafted',
		what: 'This text was drafted with AI assistance and no person has frozen it yet.',
		why: 'The mark disappears when a human adopts it. AI drafts, structures and questions; it never adopts.'
	},
	linter: {
		title: 'Definition linter',
		what: 'A check on whether a definition does the job it claims: is it enforceable, interpretive, or expressive — and does it hold together as that?',
		why: 'A rule that sounds binding but has no test invites informal enforcement, which is the failure the standard is built to avoid.'
	},
	linter_enforceable: {
		title: 'Enforceable',
		what: 'It changes what is allowed or required, and an auditor could check yes or no whether you follow it.',
		why: 'Needs a subject, a process or consequence, and somewhere it is recorded.'
	},
	linter_interpretive: {
		title: 'Interpretive',
		what: 'It says which way to lean when two good things conflict — “X over Y, by default”.',
		why: 'It guides rather than predetermines, and a decision can override it with a recorded reason.'
	},
	linter_expressive: {
		title: 'Expressive',
		what: 'It describes who you are, and binds no one.',
		why: 'Labelling it non-binding is the point: an unlabelled value sitting next to real rules is an opening for coercion.'
	},
	evidence: {
		title: 'Evidence',
		what: 'A passage from one of your own documents that says something about this clause.',
		why: 'It shows you already have language for it. It is not a definition until someone turns it into one and adopts it.'
	},
	transparency_exception: {
		title: 'Transparency exception',
		what: 'A time-bounded, justified reason that something is not visible to every member.',
		why: 'The standard allows exceptions but requires them to be explicit, reviewable and to expire — so this is a record, not a setting.'
	},
	effort_tag: {
		title: 'Effort',
		what: 'A rough sense of what answering this takes: one conversation, one meeting, or a series.',
		why: 'So a group can plan a season rather than a decade.'
	},
	ordering_weights: {
		title: 'Ordering rule',
		what: 'The weights that decide the order of your Path.',
		why: 'The tool has an opinion about what to do next and says so out loud, so you can argue with it and change it.'
	},
	self_audit: {
		title: 'Self-audit',
		what: 'A dated, recorded run of the compliance checklist: what is missing, provisional, overdue, or unresolved.',
		why: 'It changes nothing. It is the record you cite when someone asks when you last checked.'
	},
	local_definition: {
		title: 'Local definition',
		what: 'A rule your community made that the standard never asked for — quiet hours, guests, kitchen duty.',
		why: 'It carries the same weight for you as anything else, and it moves no compliance number in either direction.'
	},
	path_order: {
		title: 'Path order',
		what: 'The order Compass suggests for your open questions, so you can work through them from the top.',
		why: 'A question always comes after the ones it depends on; these settings only change what pulls a question up within that.'
	},
	path_weight: {
		title: 'Ordering number',
		what: 'The most points one reason can add to a question’s place on the Path. Questions are sorted by their total.',
		why: 'Only how the numbers compare matters: 250 next to 10 means the first reason counts 25 times as much.'
	},
	normativity: {
		title: 'MUST, SHOULD, MAY',
		what: 'How strongly the standard requires a clause: MUST is required for compliance, SHOULD is recommended, MAY is optional.',
		why: 'Only MUST clauses count toward readiness, so answering optional ones cannot inflate your progress.'
	}
};

export type HelpId = keyof typeof HELP;
