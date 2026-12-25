## Context

Measured in the vendored data of 2026-12-25: 50 spec sections, 87 questions, no
clause with more than one. 73 of them name a clause that some authored section
cites. The other 14 name a clause no community answers ("Which documents does
Layer 1 need?"), a whole spec section (2.4), or nothing (one in 2.3). Ids and
refs are the same in all five locales, and answers are plain text of at most 397
characters (356 in English). Only 3.4.4 and 3.4.5 have `good` and `bad`, three each.

## Decisions

### 1. Beside the clause, not in "What to cover"

A question carries a clause `ref`; "What to cover" belongs to a template section.
`Requirement.svelte` already quotes the clauses, so the question can sit under
the text it explains.

- *Alternative: add good and bad examples to "What to cover".* They are not
  answers to the section's question; next to example answers, a bad example
  could be read as one.
- *Alternative: a page of its own.* A member would have to leave the clause to
  find the question about it.

### 2. Every clause the section cites, not only those it owns

Both rules reach the same 73 questions, but "owned" shows them in 49 sections and
"cited" in 72. The component quotes cited clauses as well, and a question about a
quoted clause is useful whoever owns it. At most three questions appear at once.
Order: the order of the clauses.

### 3. One closed block

Closed by default, like the blocks around it, so the clause text stays first.
Within it everything is open: no second level to unfold at 375px. It is not shown
when there are no questions.

### 4. Words before colour

"Meets the rule" and "Does not, and why" are headings above their lists. Colour
or an icon may support them and never carries the meaning. The block says that
the answers and examples are RCOS's explanations, not part of the clause and not
recommendations.

### 5. A version without the file still loads

`specSections.yaml` is optional to the loader, like `annotations.yaml`, so a
module or a test fixture without it shows no block. Each question falls back to
the default locale as a whole: an answer in one language under a question in
another helps nobody.

## Decided by the user, 2026-12-25

1. **Where:** in "The requirement", as above.
2. **The 14 questions no section reaches** are left out. They could later go on
   the Standard page, under each layer's artifact rules.
3. **"In short"**, the one-sentence summary of each spec section, is left out:
   "Why it matters" already stands there, and a third wording of the same clause
   adds reading without adding an answer.
