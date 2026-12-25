## 1. Re-vendor

- [x] 1.1 Copy every file in RCOS-website's `manifest-standard.json` into `standard/` byte for byte, from `main` at `8c1fa57`, and compare with the published site; the manifest becomes `standard/upstream-manifest.json`
- [x] 1.2 Compare old and new data by key: one section added, none removed; owners, dispositions, `optional`, titles, questions and clause text unchanged

## 2. What the new data breaks

- [x] 2.1 `templateHints`: a hint starts its own sentence; table cells and continuations are left out
- [x] 2.2 "What to define here" says it was written for the RCOS template (en, de, es)
- [x] 2.3 Artifact page: the reason a section is not counted comes from its disposition (en, de, es)

## 3. Tests

- [x] 3.1 Unit: 119 sections and still 94 authored; Signatures is an instance record owning nothing; hints for Voluntary Exit in en and de, none from the obligations or constraints tables
- [x] 3.2 Integration: the Membership Agreement lists Signatures with its disposition, uncounted, never a blocker; the Path still has 93 items
- [x] 3.3 e2e: the artifact page's two labels; the note in "What to define here"

## 4. Docs and shipping

- [x] 4.1 `docs/03-data-model.md` §3b, `docs/12-clause-ownership-report.md`, `AGENTS.md`, comments that carry the count
- [x] 4.2 `pnpm version patch --no-git-tag-version` (0.23.6 → 0.23.7)
- [x] 4.3 `pnpm check:standard`, `pnpm check`, `pnpm test`, `pnpm lint`, build and e2e pass (e2e on installed Chrome: 944 passed, 87 skipped, 1 failed on a dropped connection while seeding, `definitions-index` on mobile-small; it passed 4 of 4 when repeated)
