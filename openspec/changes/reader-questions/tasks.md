## 0. Before building

- [x] 0.1 The user answers the open questions (recorded in `design.md`)

## 1. Content

- [x] 1.1 Types and loader: `specSections.yaml`, optional; `StandardView.readerQuestions(ref, locale)`
- [x] 1.2 `check-standard.mjs`: refs, empty text, `good`/`bad` lists in every locale

## 2. Display

- [x] 2.1 `requirementFor` returns the questions of the clauses it quotes, in clause order
- [x] 2.2 `Requirement.svelte`: one closed block; headings for both example lists; the note on what the text is
- [x] 2.3 Messages in en, de, es

## 3. Tests

- [x] 3.1 Unit: loading, fallback, a standard without the file, each failing check
- [x] 3.2 Unit: owned and only-cited clauses; no questions; German
- [x] 3.3 e2e: definition page and discussion sheet, 375px, axe, without JavaScript

## 4. Shipping

- [x] 4.1 `docs/00-architecture.md` §2 (the file is read now); minor version bump
- [x] 4.2 All checks, build and e2e pass
