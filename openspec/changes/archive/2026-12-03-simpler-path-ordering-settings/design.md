## Context

`docs/` and the `path-ordering` spec explain why the weights exist and why the
defaults are unbalanced (250 against 10: one structural step has to outweigh
everything a day-one community can score). None of that changes. This change
is about what a steward has to understand to use the screen.

## Decisions

1. **Starting points first, numbers last.** The three presets already exist and
   already keep the structural inputs at their shipped values. Leading with them
   means the common case needs no number at all. The numbers stay — "visible,
   editable" is a requirement — but behind a disclosure.

2. **Levels only for risk and attention.** Dependency and severity together
   decide whether the list can be worked straight through; a level control for
   them would make it easy to break that without noticing. Levels per input:

   | | Off | Low | Normal | High |
   |---|---|---|---|---|
   | risk | 0 | 5 | 10 | 60 |
   | attention | 0 | 4 | 8 | 60 |

   Normal is the shipped weight; High is the value the presets use (60), so
   choosing "The riskiest gaps for us" shows as risk = High. Low halves it.

3. **Custom values survive.** A weight set by number in Advanced that matches
   no level shows as "Custom (n)" and posts `custom`, which keeps the current
   value. Saving the levels form can never silently rewrite a number the
   steward did not touch — the same class of bug the numeric form already had
   once (250/10/10/8 became 50/12/0/0).

4. **No new row when nothing changed.** `setStrengths` with the same values
   writes no weights row and no change-log entry, so pressing Save twice does
   not fill the history with identical entries.

5. **Structure warning, not refusal.** Advanced still accepts numbers that break
   `defaultsPreserveStructure` — a community may want that — but the screen
   says so in plain words, with the minimum computed from the loaded standard
   (never hard-coded).

6. **Native `<details>` for Advanced.** It is keyboard-operable and needs no
   focus management; Bits UI is for overlays.

## Risks

- e2e tests that fill the numbers now have to open Advanced first. Updated in
  the same change.
