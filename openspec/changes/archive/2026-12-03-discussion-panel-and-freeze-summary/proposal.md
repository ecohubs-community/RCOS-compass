## Why

Testing the app locally (2026-12-03), the discussion screen's right-hand
column ("On the table") was hard to read. It stacks six things with no common
shape: a version switcher and compare link, a bordered "Responses" card, an
unbordered "What it takes to pass" list, tinted objection cards, a linter with
a larger heading than everything else, and a pinned freeze button. Each area
looks different, none says what it is for, and the order doesn't follow what a
member does: read the version, answer it, see what passing needs, check the
linter, then (for a steward) record it.

The "Freeze vN into a decision" sheet has a different problem. Most of its
fields are already filled in from what the app knows: title, decision type,
mechanism, number present, in favour, who was present. A steward still faces
them as a wall of editable inputs, and with 27 members "Who was present" alone
is 27 rows of two checkboxes. Nothing explains what a field is for, and
"may be named outside the community" doesn't say what it changes.

This is presentation only. Freeze stays one transaction, the same values reach
the service, and what "adopted" means doesn't change.

## What Changes

- **The rail is grouped into numbered steps, in the order a member uses
  them:** *Read* (the version's text, compare, putting a version back),
  *Respond* (tally, deadline, consent/abstain/object, open and resolved
  objections), *To pass* (only while a round is open), *Check* (the linter) and
  *Record* (the freeze, stewards only). Each step has a heading and a one-line
  purpose. Steps are separated by dividers, not boxes inside boxes. The
  numbering follows the steps that actually render, so it never skips.
- **The linter's line-by-line findings sit behind a disclosure.** The heading,
  the primary job and the "n of m lines" summary stay visible, with the warning
  and note counts in the disclosure's label. It's a `<details>`, so it opens
  without JavaScript.
- **The freeze sheet shows what the app already knows as text.** Title,
  decision type, mechanism, threshold, number present, in favour and who was
  present appear as label/value pairs, with an **Edit** button that shows the
  form so any value can be changed. Review date and rationale are things only
  the steward can write, so they stay as fields. Every value is still
  submitted. The form opens editable when a required value is unknown (no
  round, so no mechanism), after a refused submit, and without JavaScript.
- **Every freeze field has a `?`.** The copy is in the message registry (en,
  de, es) and the help registry reads it from there. The "Who was present" tip
  explains the consent box: outside the community a decision shows counts, and
  a name appears only if that person agreed *and* the community's publishing
  setting allows names.
- `TextField` takes an optional `help` id and draws the `?` beside its label,
  outside the `<label>`, so the field's accessible name is unchanged.

## Capabilities

### Modified Capabilities

- `discussions`: the proposal panel is grouped into ordered, labelled steps.
- `decisions`: the freeze form shows known values as text with Edit, and each
  field carries help.

## Impact

- `src/routes/(app)/c/[slug]/discussions/[id]/+page.svelte`: rail markup; the
  freeze form moves to `_components/FreezeForm.svelte`.
- New `_components/RailStep.svelte` for the step heading.
- `src/lib/components/ui/LinterPanel.svelte`: optional `collapsible`.
- `src/lib/components/ui/TextField.svelte`: optional `help`.
- `src/lib/help/registry.ts` plus `messages/{en,de,es}.json`: nine help entries.
- e2e specs that fill freeze fields press Edit first. New e2e coverage for the
  summary, the Edit override and an unedited submit.
- No schema, service, permission or route changes. Patch bump: visible change,
  no new capability.
