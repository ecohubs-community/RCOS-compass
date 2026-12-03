## Context

The rail as it stood in 0.20.1 (seen at 1440×900 on the Valle Verde fixture
with one objection on v1), top to bottom:

| Area | Shape before |
|---|---|
| "On the table" + v1 v2 … | header, uppercase eyebrow |
| text / v1 → v2 comparison, "Compare" link, "Put back" / "Ask for it back" forms | bare text, then bordered cards |
| Responses to vN | bordered card holding tally, deadline, answer form, closing details |
| What it takes to pass | unbordered, `font-medium` heading |
| Open objections | heading, then one red-tinted card per objection |
| Resolved objections | small muted heading |
| Linter on vN | unbordered, `text-title` heading (larger than all others), full findings |
| Freeze vN | pinned footer button + sentence |

Three kinds of container and three heading sizes, so a reader can't tell where
one area ends or which are peers. Objections are answers to the version but
sat after the checklist, away from the answer form.

## Decisions

### D1. Five steps, numbered by what renders

```
① Read     — the text a decision would adopt        (always, once a proposal exists)
② Respond  — can you live with it?                  (always)
③ To pass  — what the community's rule asks for     (open round on the current version)
④ Check    — the linter's advice on this text        (always)
⑤ Record   — a steward freezes it into a decision    (steward, version open)
```

The order is the order a member goes through. Objections move into
**Respond**, because they are responses: the open ones carry their own actions
(reply, amend, resolve), and they belong next to the form that raised them.

Numbers come from the list of steps that render, so a member without
freeze permission sees ①–④ and a closed round turns ③ into the linter. A
skipped number would read as something hidden.

The number is `aria-hidden`. The heading text stays exactly what it was
("Responses to v1", "What it takes to pass", "Linter on v1") so existing links
and tests still find them. Each step's purpose line sits under its heading.

### D2. Dividers, not nested cards

Steps are full-width blocks separated by `border-t border-border`. Inside a
step, only things that are a separate act keep a box: the put-back and
ask-back forms, and each open objection (still tinted `danger`, because an
open objection is the one thing on the panel nobody should miss). The bordered
"Responses" card is gone; its contents are the Respond step.

The heading style is the same in every step (`text-fg font-medium`), and
LinterPanel's `text-title` heading becomes the same size when the panel is
used in the rail (a `headingClass` prop, so the definition page is
unchanged).

### D3. Linter findings collapse; the summary does not

`LinterPanel` gets `collapsible`. When set, the heading, the "Advice, not a
gate" line, the primary job and the "n of m lines" sentence stay visible, and
the per-line findings go inside a `<details>` whose summary reads
"Show findings · 2 warnings, 1 note". A `<details>` opens without JavaScript
and is one tap at 375px with a ≥44px summary. The definition page doesn't set
it and is unchanged.

**Rejected:** collapsing the whole step. Then a member scanning the rail
wouldn't see that the linter has anything to say.

### D4. Record stays pinned

The freeze control stays in the rail's pinned footer, so it's reachable without
scrolling. It gets the same step marker as the others ("⑤ Record") so it reads
as the last step and not as a stray button.

### D5. The freeze form: summary first, Edit to change

The form moves to `_components/FreezeForm.svelte`, so its `editing` state
resets each time the sheet mounts.

- **Every input is always in the DOM.** In summary mode the field block is
  `hidden`. A hidden control is still submitted, so pressing "Record decision"
  without editing sends exactly the pre-filled values, just as before.
- **The summary** is a `<dl>`. Title, decision type, mechanism, threshold
  ("Not set" when empty), number present, in favour, and who was present: the
  ticked names as a list, and a line saying who may be named outside the
  community ("nobody yet" by default, because nobody is pre-consented).
- **Edit** is a real `<button type="button" aria-expanded aria-controls>`. It
  shows the fields and hides the summary. It doesn't toggle back: once a value
  is being changed, a summary built from the original values would be stale,
  and Cancel already throws everything away.
- **When it opens editable instead:**
  - the title or the mechanism is empty, so a required value has to be
    written (a version with no round has no mechanism);
  - the last submit was refused (`form.step === 'freeze'`), so the steward
    sees the fields they need to fix;
  - before hydration and without JavaScript, the in-page form is always
    editable, because a button that needs a script would leave the no-JS
    steward unable to change a value.
- **Review date and rationale stay as fields** in both modes. Nothing knows
  them in advance.

### D6. Help copy in the message registry

`#lib/help/registry.ts` holds English literals today, though `docs/02` §5a
says help is "translated like any other string". The nine new entries are
`messages/*.json` keys (`help_freeze_<field>_title|what|why`), read through
getters so they follow the request's locale. Existing entries stay as they
are; moving them is separate work (a follow-up, not hidden in this one).

`what` says what to fill in, and `why` says what the field is for. The
"Who was present" entry is the one with consequences, so it's written from the
code:

- `decision_attendee.consented_to_publish` is stored per attendee, from the
  "may be named" box (`+page.server.ts` freeze action).
- `outwardAttribution` (`services/attribution.ts`) names an attendee outside
  the community only when the community's `publish_names_policy` is
  `named_with_consent` **and** that attendee consented, and never after
  erasure. Everyone else is a count ("3 named of 11 present").
- The policy defaults to `roles_and_counts`: counts, no names.

So the tip says: outside the community a decision shows numbers, not names. A
name appears there only if that person agreed and the community's publishing
setting allows names. Tick it only for someone who said yes, because nobody can
agree for someone else.

### D7. HelpTip placement

`?` buttons sit beside labels, never inside a `<label>`, so "Mechanism" stays
the input's accessible name. For fieldsets the legend's text is in a span the
fieldset names with `aria-labelledby`, so "Who was present" stays the group's
name and the `?` isn't read as part of it.

## Risks

- **HelpTip's trigger is 16px**, below the 44px touch target. That's true of
  every HelpTip today. Growing its hit area with a pseudo-element would overlap
  neighbouring checkboxes in this form, so it's left as a follow-up for the
  component, not patched here.
- **On a phone the rail still comes after the whole thread.** AGENTS.md asks
  for tabs where a multi-column view collapses. That's a larger change to the
  page's shape, recorded as a follow-up.
