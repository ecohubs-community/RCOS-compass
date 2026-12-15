# Definitions answer single clauses

## Why

A section of the standard often asks for several things. "Explicitly Out of
Scope" owns three MUST clauses (2.2.3, 2.2.4, 2.2.5), and 45 of the 94 sections a
community writes own two or more. Compass allows one definition per section, and
a freeze records that definition as answering **every** required clause of the
section, whatever the text says. Two things go wrong:

- **The numbers claim too much.** A community adopts one paragraph that covers
  2.2.3. Readiness counts 2.2.3, 2.2.4 and 2.2.5, the section leaves the Path,
  and in the end the public claim can read "compliant" over clauses nobody
  wrote an answer to. The product's value is that its claims are checkable; this
  one is not.
- **A second rule has nowhere to go.** A community with a separate, older rule
  for 2.2.4 can only write it into the first text or lose it: adopting it
  replaces the first definition.

Nothing in RCOS asks for one definition per section, or for one per clause. Both
are Compass's own rules (`docs/03` §3, §4, §7; `AGENTS.md`, "One owning
definition per clause"). This change withdraws them, on the owner's decision of
2026-12-15.

If it is not built, a community keeps a register that says it answered things it
did not, and finds out from an auditor. It is also the base for the next step, a
picker that maps a passage to a layer, an artifact, a section or single clauses.

## What Changes

- **A section can hold several definitions, and a clause can be answered by more
  than one.** A clause is answered as soon as one adopted definition answers it;
  a second one does not count twice.
- **The steward confirms at the freeze which clauses the text answers.** The form
  lists the section's clauses with their text. For a new definition none is
  ticked; for a new version, those the definition already answers are. At least
  one has to be ticked where the section owns a required clause.
- **The freeze adds or overwrites, and the steward says which.** When the section
  already has a definition, the form names each one and the clauses it answers,
  and offers *Add another definition* (preselected, with a name of its own) or
  *Overwrite* one with a new version.
- **A section is answered when all its required clauses are.** A partly answered
  section stays on the Path and says what is left. Artifact completeness,
  compliance, the claim, the self-audit and the Ratification Record follow.
- **Every screen that showed "the definition" of a section shows all of them**:
  the artifact page, the Standard browser, the definitions index, the glossary,
  search, the public page, the export, the PDF and the git mirror.
- **Definitions adopted before this keep the clauses they were recorded with**
  (decided 2026-12-15). No number moves on update day. A community corrects one
  by adopting its next version.

### Out of scope, and why

- **The mapping picker** (one place to choose: layer, artifact, section, or
  clauses), suggestions by heading, and evidence on more than one clause: the next
  change. It needs this one first.
- **Own artifacts, artifact pages with placeholders, moving and reordering**: the
  change after that.
- **Renaming an adopted definition, and withdrawing one**: neither exists today
  for any definition. A name is asked once, at the freeze.
- **Detecting that two definitions contradict each other.** Compass cannot judge
  that. The form names what is already adopted, so the steward can.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `definitions`: several per section; names; status of a section and of each definition; which discussions belong to which.
- `readiness`: what makes a clause and a section answered; coverage holds one row per definition and clause.
- `decisions`: the steward confirms clauses and chooses add or overwrite; the Ratification Record finds the decision that completed the artifact.
- `discussions`: a thread that has adopted a definition stays with it.
- `artifact-detail`: a section lists every definition answering it, and what is left.
- `path-items`: a partly answered section stays, and says what is left.
- `evidence`: what "turn this into a definition" does in a section that already has one.
- `export`: every adopted definition of a section is rendered, and open clauses are named.
- `glossary`, `search`: all definitions that apply, by clause.
- `question-guidance`: a section is one Path item, no longer one definition.

## Impact

- **Schema:** one migration. It drops the unique index on (standard, section),
  replaces coverage's unique key with (definition, clause), and links threads
  that already produced a decision to the definition they adopted. No manual
  step.
- **Services:** `decisions`, `completeness`, `readiness`, `definitions`,
  `provenance`, `artifacts`, `definitions-index`, `render-artifact`,
  `public-index`, `publishing`, `path`, `evidence`, `glossary`, `lookup`,
  `layer-checks`, `export-pdf`, `search`.
- **Screens:** the freeze form, definition page, artifact page, Standard browser,
  Path, search, glossary, public artifact page.
- **Docs:** `docs/03` §3, §3b, §4, §6, §7; `docs/06`; `AGENTS.md`.
- **Version:** minor. A steward can do something new, and no deployment step is
  needed.
