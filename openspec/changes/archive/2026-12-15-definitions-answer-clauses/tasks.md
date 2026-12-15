## 1. Failing test first

- [x] 1.1 Integration test: adopt a text for one of a section's three clauses and expect one satisfied clause and an unanswered section. It fails on today's code (the freeze cannot say it).

## 2. Schema

- [x] 2.1 Replace `definition_section_idx` with two partial unique indexes (one unnamed definition per section; names unique in a section); make `clause_coverage` unique on (definition, clause) and index (community standard, clause)
- [x] 2.2 Generate the migration and add the backfill of `discussion.definition_id` from `definition_version.decision_id`
- [x] 2.3 Tests: the indexes hold; a database at the previous migration with a frozen clause thread and coverage comes through with its rows intact and the thread linked

## 3. Completeness and readiness

- [x] 3.1 `answeredSections` by covered clauses; `sectionAnswers` with owned and open clauses
- [x] 3.2 Shared helpers: definitions of a section as a list, `definitionName` and `publicName`, coverage by definition, and "which discussions concern this definition" (D5)
- [x] 3.3 Tests: partly answered, answered by two together, two on one clause counted once, clauseless section, provisional and past review with two definitions, compliance and claim false while a clause is open, self-audit lists the open clause

## 4. Freeze

- [x] 4.1 `FreezeInput.answers` and `target`; validation; coverage replaced per definition; thread linked; name rules; `createDefinition` accepts a named second definition
- [x] 4.2 `freezeOptions` for the form: the clauses on offer, who answers each, existing definitions, whether to ask
- [x] 4.3 Ratification Record by D11
- [x] 4.4 Tests for every scenario of the two new `decisions` requirements and the `discussions` one, with member refused, another community's definition, a double submit and a rolled-back reference number
- [x] 4.5 Move existing tests and the seeds to state what they answer

## 5. Services that read "the definition of a section"

- [x] 5.1 `provenance`: discussions, related, statuses by definition and by section
- [x] 5.2 `definitions-index`, `artifacts` (rows, blockers, publication), `path` and `ordering` (open clauses)
- [x] 5.3 `render-artifact` with its Markdown, PDF, mirror and public-page adapters; `public-index`, `publishing`
- [x] 5.4 `glossary`, `lookup`, `search`, `layer-checks`, `evidence`, linter's "already binding in", review-due notification
- [x] 5.5 One integration test with two definitions in one section that checks each surface, as a steward, as a member with one restricted, and as a stranger; tests for the Path, evidence and scoring scenarios

## 6. Screens

- [x] 6.1 Freeze form: "What this text answers", add or overwrite, name; works without JavaScript and at 375px; help entries
- [x] 6.2 Definition page: name, section, clauses it answers, other definitions of the section, "Propose change" to a linked thread
- [x] 6.3 Artifact page, Standard browser, Path, search, glossary, publishing settings, public page
- [x] 6.4 Copy in English, German and Spanish
- [x] 6.5 Playwright: freeze one clause, see the section partly answered, add a second definition, see it answered; the same freeze without JavaScript and at phone width; existing specs state what they answer

## 7. Docs and release

- [x] 7.1 `docs/03` §3, §3b, §4, §6, §7; `docs/06`; `docs/07` (resolution of finding 2 withdrawn); `AGENTS.md` traps; glossary help copy that says "one definition"
- [x] 7.2 Version bump 0.22.0 → 0.23.0
- [x] 7.3 Full checks, and the flow in the browser on desktop and phone width
