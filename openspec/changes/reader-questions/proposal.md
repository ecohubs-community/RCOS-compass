## Why

A member reading a clause often has a question the clause does not answer in
plain words: "Can we ask members to help wherever needed?" RCOS publishes 87 such
reader questions with answers, in five languages. On 2026-12-25 two of them, on
the limits of an obligation (3.4.5) and the right that belongs to it (3.4.4),
gained examples that meet the rule and examples that do not, each with the
reason. Compass vendors the file (`specSections.yaml`) and shows none of it.

"What to cover" helps a group write an answer to a template section. This is a
different kind of help: it explains one clause of the standard, at the place
where the clause is quoted.

## What Changes

- **The loader reads `specSections.yaml`** and serves the questions of a clause
  in the community's language.
- **"The requirement"** gains one closed block, "Questions about these clauses",
  under the quoted clauses: the question, its clause reference, the answer and,
  where RCOS gives them, "Meets the rule" and "Does not, and why". It appears
  wherever that component does: the definition page and the sheet a discussion
  opens from a clause reference.
- **`check:standard`** validates the questions.

Version: `0.23.8 → 0.24.0` — members can read something they could not before.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `question-guidance`: reader questions beside the clauses they explain.
- `standard-content`: the questions are loaded and validated.

## Impact

- `src/lib/server/standard/{types,index}.ts`, `services/requirement.ts`,
  `Requirement.svelte`, `scripts/check-standard.mjs`, messages in en, de, es.
- 72 of the 94 sections a community writes get at least one question.
- No schema change, no AI use, no effect on any count.
- **Not here:** the mapping workspace's clause card, public pages and exports.
