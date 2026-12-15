## Context

`definition` has a unique index on (community standard, section), so a section has
one definition. `freeze` resolves the thread to that row, creating it the first
time, and writes `clause_coverage` for every countable clause the section owns.
`clause_coverage` is unique on (community standard, clause).

"Is this section answered?" is asked in one place, `answeredSections`, and it means
"has an adopted definition". Readiness counts coverage rows. The two agree only
because a freeze always claims every clause.

Eleven services read "the definition of a section" through a map keyed by section.
With two rows per section such a map silently keeps the last one, so each has to be
changed, not only the schema.

In core 0.1, the 94 authored sections own 171 countable clauses and 14 MAY
clauses; 30 own no countable clause.

Reasoning relied on: `docs/03` §3 (definition), §3b (completeness), §4 (coverage),
§5 (derived status), §6 (freeze), §7 (arithmetic), §10 (visibility).

## Goals / Non-Goals

**Goals:**
- What a community is recorded as having answered is what a steward confirmed.
- Several definitions in one section, each with its own versions, decisions,
  discussions, review date and visibility.
- No number changes when an instance updates.

**Non-Goals:**
- The mapping picker, own artifacts, moving and ordering (later changes).
- Renaming or withdrawing an adopted definition.
- Judging whether two definitions agree.

## Decisions

### D1. A clause may be answered by several definitions

Coverage becomes unique on (definition, clause). A clause is satisfied when at
least one adopted definition covers it, and counts once.

*Rejected: one definition per clause, with adoption moving the clause.* Moving
2.2.4 from "What we don't do" to a new text would leave the first text still
saying something about 2.2.4 and still in force, while the record says it does
not. Two rules that both speak about a clause is what is true. The owner chose
this on 2026-12-15.

*Rejected: refusing*, as the spec said. It takes two decisions for one.

Consequences, each the strict reading: a clause is provisional, or past review,
when **any** adopted definition answering it is. Compliance already counts
definitions, so it needs no rule of its own.

### D2. A section is answered by its clauses, not by having a definition

`answeredSections` returns a section when every countable clause it owns is
covered by an adopted definition. A section owning no countable clause is answered
by any adopted definition, as today. Every caller keeps its signature: Path,
progress, compliance, claim, self-audit, layer checks, publishing, lookup.

It reads `sectionAnswers`, which returns for each section the countable clauses it
owns and the ones nobody answers, so every surface that says "2 of 3" reads the
same thing.

### D3. The freeze is told what the text answers

`FreezeInput` gains `answers` (clause keys) and `target`.

- Offered: every clause the section owns with disposition `defined_by_section`,
  except INFORMATIVE ones, so MUST, SHOULD and MAY. Each shows its reference,
  normativity and text. A MAY clause can be recorded; it still moves no number.
- `answers` must be a subset of that list, or 400.
- If the section owns a countable clause, at least one clause must be ticked, or
  400 "Tick at least one clause this text answers." A text that answers none of
  them is the community's own rule, which has its own path.
- Coverage of the definition is replaced by the ticked clauses. Dropping one is
  possible, and leaves it unanswered unless another definition covers it. The form
  says so. `decision_clause` holds what each decision claimed, so nothing is lost.
- What the form needs (existing names, who answers what) is loaded only for someone
  who may freeze.
- A local definition answers no clause, so one given for it is refused.

*Rejected: deriving it from the linter or a model.* The AI line: a model may
suggest, a person confirms. A later change can suggest ticks.

*Rejected: defaulting a missing `answers` to everything.* That is the bug.

### D4. Add or overwrite

`target` is `{ kind: 'new', title }` or `{ kind: 'version', definitionId }`, and is
read only where the form asks.

| Thread | Section has | Form asks | Adopts |
|---|---|---|---|
| on a definition | — | nothing | its next version |
| on a section or clause | no definition | nothing | a new one, named by the section |
| on a section or clause | only one, never adopted | nothing | that draft, as today |
| on a section or clause | an adopted one, or more than one | add or overwrite | what was chosen |

*Add* is preselected: it never removes a rule from force by accident. A freeze that
should have asked and got no `target` is refused with 400. The form also sends the
adopted versions it was read from, and a freeze where those have moved is refused
the same way: otherwise a stale form would replace a decision made in the
meantime, and drop the clauses it answered. `definitionId` must be a definition of that section in that
community; anything else is 404.

*Rejected: offering add on a thread opened on a definition.* "Propose a change"
opens that thread; its subject is that text. For another definition, start from
the section.

### D5. A thread belongs to what it adopted

A freeze sets `discussion.definition_id` to the definition it adopted. The next
freeze of that thread is that definition's next version, without asking. The
migration does the same for threads that already produced a decision, through
`definition_version.decision_id`.

Which discussions concern a definition:
1. a linked thread: only that definition;
2. an unlinked thread on a countable clause of the section: the definitions that
   cover that clause, plus any never adopted;
3. any other unlinked thread on the section: all of its definitions.

So a discussion about 2.2.4 does not mark the text that answers 2.2.3 as being
rediscussed. With one definition covering the whole section, the result is what it
is today. "Propose change" on an adopted definition's page goes only to a linked
thread; otherwise the page offers to start one on the definition. One not adopted
yet still leads to its section's thread, which adopts it. Before, it could open an
unlinked one, which would now lead to *add*.

### D6. Names

The first definition of a section has no title of its own and shows the section's.
Another one must be given a name, unique in the section (ignoring case, and not
the section's own title). Held by two partial unique indexes: at most one unnamed
definition per section, and no two with the same title.

`definition.title` was null for every standard definition, so every place that fell
back from section title to `title` is turned round: own name first. One helper,
`definitionName`, does it.

**A name is content.** Until now a restricted definition could be listed by its
section's title, which is public. A name is not. Where a restricted definition is
listed for a reader who may not read it, it shows the section's title. The places
that list definitions without filtering by audience are the layer checks, the
artifact page, the linter's "already binding in" finding and the review-due
notification. A second helper, `publicName`, gives the section's title for a
restricted definition, and those four use it. (A publication decision cannot name
one: publishing or withdrawing an artifact is refused while it holds a restricted
definition.)

### D7. Status

`definitionStatus` is unchanged and is applied twice: to one definition, with its
own threads (index, definition page, rows under a section), and to a section, with
`adopted` meaning *answered* (D2). A section with an adopted definition that is not
fully answered shows "2 of 3 required clauses answered" instead of a chip, because
no status word is true of it. No new word enters `<StatusChip>`.

### D8. What an outsider reads

`RenderedSection` holds `answers[]`, each with its name (or none), text, references,
decision and provisional flag, and `open[]`, the required references nobody answers.
Public page, Markdown, PDF and mirror render from it. Answers are ordered by their
first reference, then adoption date.

`open` is computed over all adopted definitions whatever their visibility, and
shown only where the reader sees at least one answer. A clause answered by a
definition they cannot read is therefore simply not listed as open.

### D9. The Path keeps the section, with what is left

One item per section stays (`2026-10-01-path-question-guidance`). A partly answered
section carries "Still open: §2.2.4, §2.2.5", prefills the first open clause, and
is weighed by its open clauses. An untouched section scores exactly as before.

A thread about what is answered already, linked to a definition or on a clause one
covers, is not offered as the item's open discussion: it would hide that nobody
has started on the rest.

### D10. Evidence

"Turn this into a definition" keeps its three cases, with "existing" now meaning a
definition that concerns the evidence's clause (D5). If the section has adopted
definitions and none covers the clause, it opens a discussion on that clause with
the passage as its proposal, and the steward adds or overwrites at the freeze.

### D11. The Ratification Record

It is the decision that completed the artifact. With several answers per clause:
the earliest adoption among the definitions covering each clause, the latest of
those in each section, and the latest of the sections. A further definition added
to a finished artifact does not move it.

### D12. The Decision Matrix follows the same rule

A freeze is provisional until the Decision Matrix is complete, and complete now
means every required clause in it is answered. A community that adopts half a matrix
stays provisional. That is what `docs/03` §7 asks for. Communities whose matrix is
already adopted are unaffected, because their coverage is kept.

## Risks / Trade-offs

- **Old records still over-claim.** A definition adopted before this is recorded
  for every clause of its section, unchecked. → Decided: keep. The definition page
  lists the clauses it answers, so it is visible, and the next version corrects it.
- **Two rules may contradict.** → The form names existing definitions and the
  clauses they answer, next to the choice.
- **A missed section-keyed map drops a definition silently.** → `definitionsBySection`
  returns lists, so the compiler finds its callers; the rest were found by
  searching for `sectionKey`, and one integration test adopts two definitions in
  one section and checks each surface.
- **Section rows grow long on a phone.** → Each definition is one line with its
  references, stacked.
- **Rollback.** The new indexes allow what the old ones refuse, so an older image
  over data with two definitions in a section would show one of them, and its
  freeze would fail on the coverage conflict. Going back means restoring the
  snapshot taken before the update, as for any migration.
