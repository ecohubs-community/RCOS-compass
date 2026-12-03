## Context

A claim (`evidence` row) is one passage today: `passage_id`, an optional excerpt
range into that passage's text, and `quote`, the passage's whole text at the time,
kept so the claim stays readable when the passage goes. `(community_id,
passage_id, clause_key)` is unique. Every reader assumes one passage:
`workspaceView` builds one card per row and highlights its passage, `buildPaper`
marks its excerpt, `mapping-counts.ts` counts identified passages by joining on
`passage_id`, `reconfirmCandidates` matches `sha256(quote)` against the new
file's passages, and `turnIntoDefinition` drafts from `quote`.

On the client (`pdf-selection-mapping`), both views report one
`{passageId, words, near}`. The page selects that passage (so its text arrives
with the page it is on) and derives the excerpt with `findExcerpt`. A selection
whose start and end fall in different paragraphs is refused
(`onselectionproblem`). The original PDF view scrolls through every page, so a
drag across a page break is easy to make and always refused. The text view shows
one page, so the second half of a split paragraph cannot even be reached in the
same drag.

## Goals / Non-Goals

**Goals:**
- One claim over several passages of one document: one clause, one state, one
  confirmer, one card, one draft.
- Reach it from a drag across paragraphs (including a PDF page break), and by
  adding passages one at a time from any page: at 375px, with the keyboard,
  with no drag and nothing on hover.
- Stale and re-confirm rules hold for every part. Nothing is repointed except by
  a member.
- No change to the AI task, its schema or its prompt. Everything works with
  `AI_PROVIDER=null`.

**Non-Goals:**
- Parts from two documents. A rule split across files is two claims.
- The model suggesting multi-part claims. That would be a new AI task fixture
  and is not needed for the case at hand.
- Reordering parts by hand (Decision 2).
- Multi-part mapping without JavaScript. Without it, a paragraph is still
  mapped whole, as today.

## Decisions

### 1. One evidence row with an ordered list of parts, not a join between rows

The claim stays one `evidence` row. Its existing columns (`passage_id`,
`excerpt_start`, `excerpt_end`, `quote`) are **part 1**. Parts 2…n go in a new
table:

```
evidence_part
  evidence_id   → evidence.id   on delete cascade
  ordinal       2..n            (PK with evidence_id)
  passage_id    → passage.id    on delete set null   (null once gone, like evidence)
  quote         the passage's text when the part was recorded
  excerpt_start, excerpt_end    nullable; both or neither, start < end
```

- *Alternative: "continue onto the next passage", a link from one evidence row
  to another.* Two rows mean two states, two confirmers and two cards for one
  statement. A member can dismiss one half and confirm the other. Coverage and
  the card count would see the clause twice. `turnIntoDefinition` would draft
  from half. Every reader would have to walk the chain to find the claim. That
  is the bug we started from, spread over two rows.
- *Alternative: move every part, including the first, into the child table.*
  This is the cleanest shape on paper. It means copying every existing row,
  rewriting the raw-SQL counts, the AI insert, the unique pair index and every
  reader, for no difference anyone could see. The existing columns already are
  part 1.
- `quote` stays **per part**. Re-confirmation matches each part's words against
  the new file's passages by hash (Decision 6), which needs each part's own
  text. A single joined `quote` could not be split back reliably.
- The unique pair stays on part 1: `(community, first passage, clause)`.
  Re-mapping the same first passage to the same clause **replaces** the part
  list with what was submitted, in one transaction. That is the existing
  upsert, now covering the parts as well. So mapping ¶7 + ¶1 (next page) to
  §3.6.2 over an AI suggestion of ¶7 for §3.6.2 confirms that row with both
  parts. No duplicate appears beside it.

### 2. Parts are one document's paragraphs, always in document order

The service (`mapPassages`) refuses: no parts, more than 12, the same passage
twice, a passage of another community (404, as for one that does not exist), a
passage of a different document than the first part (400), a heading (400), and
an excerpt outside its own passage (400). Twelve parts is far more than a split
paragraph needs, and a cap keeps one form post bounded.

It **sorts the parts by (page, ordinal)** before storing them. Order is then never
a member's choice, so the card needs no reorder control: no drag on a phone, no
move-up/move-down buttons. A member who adds page 3's half first and page 2's
second still gets the document's order.

### 3. Selections that run across paragraphs

`SelectedWords` gains a `reach`, saying which part of a paragraph the selection
covers:

| reach | meaning | how the excerpt is found |
|---|---|---|
| `within` | starts and ends in this paragraph | `findExcerpt` (unchanged) |
| `toEnd` | starts here, runs past its end | the occurrence of a **prefix** of the words that runs to the end of the text, nearest `near` |
| `fromStart` | starts before it, ends here | the shortest **suffix** of the words that the text starts with |
| `all` | starts before and ends after it | the whole paragraph, no excerpt |

The new matching cases are in `findExcerpt` itself, run by the same whitespace
and hyphen rules: `toEnd` succeeds when the text runs out, and `fromStart`
skips the words' head (the earlier paragraph, a running header, a page number,
the `¶n` link) until the rest matches from offset 0. A `toEnd` excerpt that
starts at 0 is the whole paragraph, so it is stored with no excerpt, and so is a
`fromStart` one that ends at the text's end.

- **Text view** (`PaperView`): the anchor and focus are in two `[data-passage]`
  elements of the page. Every paragraph between them in DOM order is reported:
  the first `toEnd` with its `near`, the middle ones `all`, the last
  `fromStart`. Headings in between are skipped.
- **Original view** (`PdfViewer`): the first and last rects are already
  hit-tested to paragraphs. Every paragraph of `paragraphLines` (already in
  document order, headings excluded) from the first to the last is reported the
  same way. That covers a page break: the paragraph at the foot of page 2 is
  `toEnd`, the one at the top of page 3 is `fromStart`.
- More than 12 paragraphs in one selection: the old message, now "select fewer
  paragraphs, or add them one at a time", and no card.
- Every part reports the **whole** selection string as `words`. The matcher
  picks out this paragraph's share, and the viewer does not need any text it
  lacks (the PDF view still sends positions, never other pages' text).

### 4. Resolving several pending selections, one page at a time

A paragraph's text is only on the client while its page is loaded. So the page
keeps a **queue** of `SelectedWords` and a list of **resolved parts**
(`{passageId, page, number, excerpt | null, text}`). An effect resolves the head
of the queue once `data.selected` is that passage and its text is in
`data.paper`. It pushes the part and moves on, selecting the next queued
passage through the existing `select` (`replaceState`, `noScroll`). A two-page
paragraph costs two `load`s, the same request each single selection makes today.
Resolved parts keep their own text, so they survive navigating to another page.
The words never reach the URL. Only `?passage=` does.

A new selection or a paragraph click **replaces** the parts, as today, unless
the member chose *Add a passage* (Decision 5). Then it is **appended**. If the
passage is already a part, it replaces that part. A selection that starts on a
paragraph that already has a claim opens no card, as today. In add mode such a
paragraph can be added, because the member is deliberately building a claim.

### 5. The hand-map card gathers parts, at every width

`HandMapCard` takes `parts` instead of one `passageId` and `excerpt`:

- One part: as today ("Map ¶3 by hand", the excerpt or "the whole paragraph").
- Several: "Map these N passages together", then a list: "Page 2 ¶7", the
  stored words (or the paragraph's opening, marked whole), and a **Remove**
  button per part (`min-h-11`, a real `<button>`, labelled with the ¶).
- **Add a passage** (`min-h-11`) puts the page into add mode, with a
  `role="status"` line: "Select words or tap a paragraph to add, on this page or
  another". A **Cancel** button leaves add mode. Page links (‹ ›) stay usable
  throughout, so the next page is a tap away on a phone and a link away by
  keyboard.
- The form posts the parts as repeated `passageId` / `excerptStart` /
  `excerptEnd` fields, empty excerpt fields meaning whole. One part posts
  exactly what it posts today, so the no-JS whole-paragraph path is unchanged.
- *Add a passage* renders only after hydration: without JavaScript there is
  nothing to keep the parts across a page load.

This is the phone and keyboard route. In the queue's "see in the page" view at
375px: tap ¶7 (the card offers it whole), *Add a passage*, ›, tap ¶1, *Map*.
No drag, nothing on hover, every control is 44px. Word selection in the text
view also settles on `selectionchange` (400 ms quiet, de-duplicated), as the PDF
view already does. Touch selection handles fire no `mouseup`, and this makes
selecting words work on a phone too.

The original view draws every pending part's lines, not just one paragraph's.
`pending` becomes a list.

### 6. Stale, re-confirmation, and the AI path

- **Stale.** Parts are one document's (Decision 2), so `staleEvidenceForDocument`
  still stales the row through part 1. Every part's `passage_id` nulls through
  its FK. A stale multi-part claim stays readable with all its quoted words.
- **Re-confirm candidates.** A stale claim is offered only when **every** part's
  quote hashes to a paragraph of the current file, each to a different one, and
  those paragraphs come in the same order as the parts. One part changed, or the
  halves swapped round, means the file no longer says what was claimed, so the
  whole claim stays stale and readable, as a one-part claim whose paragraph
  changed does today. The settled-pairing check keys on the new first passage.
- **Re-confirming** is still a member's act (`mapping.confirm`). In one
  transaction it points part 1 and every later part at its matched passage. If
  the new first passage already has a row for the clause, that row is confirmed
  and gets the claim's later parts. The stale row stays stale, as today. Nothing
  changes without that act.
- **AI.** The model still sees and suggests one passage per claim. Its schema,
  prompt and fixtures are unchanged, so injection and `AI_PROVIDER=null`
  behaviour are unchanged. A suggestion for the first passage of a multi-part
  claim for the same clause is a no-op (`onConflictDoNothing`, as today). A
  suggestion for a *later* part's passage is a separate one-passage suggestion a
  member answers. We do not suppress it: it is the model's opinion about that
  paragraph alone. `changeClause` copies the parts onto the corrected claim.

### 7. Words of a claim, everywhere they are read

One shared function, `claimWords(parts)` in `$lib/shared`, joins parts:
a hyphen the extractor's rule would join (`joinsAcrossHyphen`) joins without it;
a part ending in sentence punctuation (`. ! ? : ;`, after closing quotes or
brackets) starts a new paragraph (`\n\n`); anything else continues with a space.
So a paragraph split at a page break drafts as one paragraph, and two separate
rules draft as two. `turnIntoDefinition` (draft body and proposal),
`definitionOrigin` and `evidenceForDefinition` use it over the parts' quotes.
The workspace card uses it over each part's excerpt-or-whole text.

### 8. What the workspace shows

- A card is still one per claim, at its first part's position. It gains
  `parts: {passageId, page, number}[]`. The "where" line names every part when
  there is more than one ("p. 2 ¶7 and p. 3 ¶1"). Selecting any part's passage
  selects the card, and that passage counts as "has claims", so the hand-map
  card does not offer it again.
- `buildPaper` and the PDF highlights receive one claim row per **part**, so
  page 3's half is highlighted with its own excerpt, in the same state.
- `governancePages` includes every part's page.
- `documentCounts` (identified, open) still counts the passage a claim starts
  at. A later part is not a second identified passage, and its claim is already
  counted. This keeps the raw SQL in `mapping-counts.ts` unchanged.

## Risks / Trade-offs

- **[Part 1 is special in storage]** → Every reader goes through two helpers,
  `partsOf(db, rows)` (server) and `claimWords` (shared). The asymmetry stays in
  `evidence.ts`, and tests pin the readers.
- **[`fromStart` picks too short a suffix]** when the paragraph's opening words
  also appear at the end of the earlier paragraph → the shortest suffix that
  matches from offset 0 *and runs to the end of the words* is unique for any
  realistic text. The card shows the stored words before anything is
  submitted.
- **[Selections across many paragraphs]** → Capped at 12, with a message.
- **[Two `load`s for a two-page selection]** → Each is the request a single
  selection already makes. They run one after the other, and the card appears
  once the first part resolves.
- **[A crafted form]** → Every part is checked to be in the caller's community
  (404 otherwise, as for a single passage), in the same document, a paragraph,
  and with an excerpt inside its own text. Duplicates and more than 12 parts are
  refused.
- **[Rolling back]** → The table can be dropped. Rows keep part 1, which reads
  exactly as a one-part claim did before this change. Only the later parts' words
  would be lost.

## Migration Plan

One drizzle migration creates `evidence_part`. No backfill: every existing row is
a one-part claim. Runs at boot like every migration.
