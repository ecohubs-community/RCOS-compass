## Why

A community's rule does not always sit in one paragraph. The case that prompted
this: a member uploaded a PDF whose paragraph on leaving the community breaks
across a page, and could map only the half on the first page. Today a claim is
one passage. Selecting words that run from one paragraph into the next is refused
with "select within one paragraph" (`pdf-selection-mapping`, design decision 2),
and nothing lets a member add the rest from the next page. So the evidence on
record says half of what the document says. A reviewer checking the claim, or a
definition drafted from it, starts from half a rule.

Reasoning: `openspec/specs/evidence` ("A passage is mapped to a clause by a
person", "Evidence goes stale rather than disappearing"),
`openspec/specs/document-viewer` ("A selection maps to the words the member
selected"), `openspec/specs/mapping-workspace` ("Below 1024 pixels, mapping is a
queue…"), `openspec/changes/archive/2026-09-25-pdf-selection-mapping/design.md`
(the pending-selection path this builds on), `docs/03-data-model.md` (evidence),
`docs/04-security.md` §1 (`mapping.confirm`), `docs/02-component-guidelines.md`
(no drag, no hover-only controls, 44px targets).

## What Changes

- **One piece of evidence can rest on several passages of the same document**,
  kept in document order, each with its own excerpt or whole. It is still one
  claim: one clause, one state, one confirmer, one card, one definition draft.
- **A selection that runs from one paragraph into the next becomes one claim
  over both**, in the text view and the original PDF view, including a selection
  across a page break in the PDF. It used to be refused.
- **The hand-map card can add another passage**: "Add a passage", then select
  words or tap a paragraph anywhere in the document, on this page or another.
  Each part has a *Remove* button. This is the route on a phone (375px) and for
  the keyboard: no drag, nothing on hover, 44px targets.
- **A definition drafted from such a claim gets all of its words**, joined back
  into one paragraph where the first part stopped mid-sentence.
- **Stale and re-confirm rules cover every part.** When the file is replaced, the
  whole claim goes stale. It is offered for re-confirmation only if every part's
  words are still in the new file. Re-confirming points each part at its new
  passage, as the member's act. Nothing is repointed on its own.
- The AI path is unchanged: a model still suggests one passage per claim, and
  everything here works with `AI_PROVIDER=null`.
- Cross-community and cross-document parts are refused at the service, so a
  crafted form cannot build a claim over another community's passages.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `evidence`: a claim can rest on several passages of one document, and the
  stale and re-confirm rules apply to every part.
- `document-viewer`: a selection across paragraphs becomes a multi-part
  excerpt instead of being refused, and the hand-map card can gather passages
  from other pages.
- `mapping-workspace`: the queue's hand-map card gathers several passages too,
  at 375px.

## Impact

- Schema: new table `evidence_part` (the second and later parts of a claim), one
  migration. Existing rows are one-part claims and need no data migration.
- `src/lib/server/services/evidence.ts`: `mapPassages`, plus part-aware
  `changeClause`, `reconfirmCandidates`, `reconfirmStale`, `turnIntoDefinition`
  and `definitionOrigin`. `workspace.ts` and `provenance.ts` read the parts.
- `src/lib/shared/excerpt.ts`: matching a selection that runs into or out of a
  paragraph. `src/lib/shared/claim-words.ts`: how parts join back into words.
- `PaperView.svelte`, `pdf/PdfViewer.svelte`, `HandMapCard.svelte`,
  `MappingQueue.svelte`, `SuggestionCard.svelte`, the document route's
  `+page.svelte` and `+page.server.ts`, and `messages/en.json`.
- Version: minor (members can do something new), 0.20.1 → 0.21.0.
