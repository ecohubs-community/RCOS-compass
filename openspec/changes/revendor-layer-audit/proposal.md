## Why

RCOS-website finished an audit of its templates, layer by layer (RCOS-website
#44–#47, 2026-12-25 generation). Rules the standard fixes are now plain text in
a template instead of a `_<…>_` placeholder, several lists became tables, and
the Membership Agreement gained a signature block. No clause text changed.
Compass vendors that data and should show what RCOS now publishes.

Three things Compass does with the data stop being true with the new:

1. **Template hints.** Compass picked the placeholders that "end as a sentence"
   as example answers, on the grounds that table cells never end in a full stop.
   Now they do: "e.g. 8 hours per month." and "e.g. The decision record contains
   the assessment." would be shown as examples of nothing, against
   `question-guidance` ("fragments of a table row MUST NOT be shown").
2. **"What to define here"** now refers to sentences only the template holds —
   "the first two points come from the standard; keep them" — in 52 of the 94
   sections a community writes; before, in one. Compass does not publish the
   template's text, so a member looks for points that are not there.
3. **The label on sections nobody writes.** Every one said "Written from a
   decision — not counted". That is true of a Ratification Record and false of a
   signature block, which one person fills in on their own copy. It was already
   false of the log entries and of the Role Registry's overview table.

Reasoning: `docs/09-standards-versions-modules.md` §5.4 (vendored, pinned,
re-vendored by hand); `docs/03-data-model.md` §3b (what counts).

## What Changes

- **Re-vendor RCOS-Core 0.1**, every file in the manifest byte for byte.
  - One new section, `membership-agreement.signatures`: `instance_record`, cites
    3.2.2, owns nothing. 118 → 119 sections; 94 authored, 93 required and 171
    countable clauses stay as they were.
  - No section, artifact or clause key was removed or renamed; no owner,
    disposition, `optional` flag, title or question changed.
  - In every locale: instructions of 68 sections (70 in German), placeholders of
    60 (61 in German and Portuguese), example answers of 5, sub-questions of 2,
    rationale of 3, summaries of 5 artifacts.
  - `order` of six artifacts (Layers 1 and 5). Compass does not read it.
  - `specSections.yaml`: optional `good` and `bad` examples for two questions.
    Compass does not read that file.
- **Template hints** must also start a sentence of their own, so a hint names
  what it is an example of. 64 hints remain.
- **"Safeguards and Failure Modes" has no example.** RCOS publishes none for it,
  and the template's one hint is now a fragment ("e.g. three or more governance
  failures within X months"). Its sub-questions still show. The spec and the test
  name this one exception, so it ends when upstream publishes an example.
- **"What to define here"** says it was written for the RCOS template, and where
  the standard's own text is on this screen.
- **The artifact page** says why a section is not counted, by its disposition.

Version: `0.23.6 → 0.23.7` — copy and a fix; nothing a member can newly do.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `question-guidance`: which template placeholders are shown as examples; the
  instructions say which document they were written for.
- `artifact-detail`: a section nobody writes says why.

## Impact

- **Existing communities lose nothing.** Answers hang on section and clause
  keys, and every key a community can have used is still there with the same
  owner. The Path keeps its 93 items and its order; readiness, completeness and
  the outward claim compute the same figures. No schema change, no migration.
- **Adopted text is not re-read against the new examples.** Two example answers
  are stricter than before. Changing a secondary purpose is now a Constitutional
  decision, which the template says too. Taking on debt is one in RCOS's example
  and advice only: the standard asks for limits on debt, not for a Constitutional
  decision.
  A community that adopted the older wording keeps its text, and Compass does
  not flag it.
- Code: `services/requirement.ts`, `services/artifacts.ts`,
  `Requirement.svelte`, the artifact page, messages in en, de, es.
- **Not here:**
  - *Good and bad examples of the reader questions.* They belong to
    `specSections.yaml`, whose questions Compass shows nowhere. Showing them
    means a new surface, not an addition to "What to cover".
  - *Artifacts in the standard's `order`.* Compass lists them by title or key
    within a layer, and always has. Following `order` would also move Path items
    for existing communities, which is a decision of its own.
  - *Publishing the template's fixed sentences as data.* The real fix for (2);
    it belongs in RCOS-website.
