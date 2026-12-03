## 1. Schema

- [x] 1.1 `evidence_part` in `src/lib/server/db/schema/documents.ts` (evidence_id cascade, ordinal ≥ 2, passage_id set null, quote, excerpt range with a both-or-neither check); `pnpm db:generate`

## 2. Service

- [x] 2.1 `mapPassages(ctx, {parts, clause})` in `evidence.ts`: permission, writable community, 1–12 parts, distinct, all in the caller's community (404), one document, paragraphs only, excerpts inside their passage; sorted by (page, ordinal); upsert on the first passage's pair and replace the later parts in one transaction. `mapPassage` becomes the one-part case
- [x] 2.2 `claimWords` in `src/lib/shared/claim-words.ts`; `partsOf` server helper; `turnIntoDefinition`, `definitionOrigin`, `evidenceForDefinition` read all parts
- [x] 2.3 `changeClause` copies parts; `reconfirmCandidates` requires every part to match a distinct current passage; `reconfirmStale` repoints every part
- [x] 2.4 `workspaceView`: card `parts`, paper/PDF highlights per part, any part's passage selects the card, `governancePages` per part
- [x] 2.5 Tests (integration): happy path, chosen out of order, re-map replaces parts, permission denied, another community's passage (404), another document, a heading, duplicates, too many, excerpt outside its passage, `AI_PROVIDER=null`; drafting joins the parts; stale + re-confirm with both parts unchanged, and with one changed; workspace card and highlights; registry row for `evidence.mapPassages`

## 3. Matching selections across paragraphs

- [x] 3.1 `findExcerpt(text, words, near, reach)` with `toEnd`, `fromStart`, `all`; unit tests including a running footer between the halves and the `¶n` link text
- [x] 3.2 `claimWords` unit tests: hyphen join, mid-sentence continuation, sentence end starts a new paragraph

## 4. UI

- [x] 4.1 `PaperView` reports every paragraph a selection touches with its `reach`, skipping headings; settles on `selectionchange` for touch, de-duplicated
- [x] 4.2 `PdfViewer` reports every paragraph from the first to the last hit, in document order; `pending` becomes a list
- [x] 4.3 `+page.svelte`: queue of pending selections resolved one page at a time; resolved parts; add mode; too-many message
- [x] 4.4 `HandMapCard` lists parts with *Remove*, *Add a passage*, *Cancel*; repeated form fields; `MappingQueue` passes the same through; `+page.server.ts` `map` reads repeated fields
- [x] 4.5 `SuggestionCard` names every part's page and ¶
- [x] 4.6 Tests (e2e): text view selection across two paragraphs offers both and records one claim; gathering a paragraph from the next page at 375px by tapping

## 5. Shipping

- [x] 5.1 `pnpm check`, `pnpm test`, the new e2e tests
- [x] 5.2 `package.json` 0.20.1 → 0.21.0 (minor: members can map several passages as one claim)
