## 1. Rail steps

- [x] 1.1 `_components/RailStep.svelte`: number marker (aria-hidden), heading, purpose line, divider; heading id passed in
- [x] 1.2 Rail markup: Read, Respond (with open and resolved objections), To pass, Check; numbering from the steps that render
- [x] 1.3 `LinterPanel`: `collapsible` puts per-line findings in a `<details>` with counts in its summary; `headingClass`; definition page unchanged
- [x] 1.4 Record footer carries the step marker
- [x] 1.5 Step copy in `messages/{en,de,es}.json`

## 2. Freeze form

- [x] 2.1 `_components/FreezeForm.svelte`: the form moved out of the page, unchanged in what it submits
- [x] 2.2 Summary `<dl>` with Edit; fields `hidden` but present in summary mode; opens editable when title/mechanism empty, after a refused submit, and before hydration
- [x] 2.3 `TextField` `help` prop; fieldsets named by `aria-labelledby`
- [x] 2.4 Nine help entries in `messages/{en,de,es}.json`, read by `#lib/help/registry.ts` through getters

## 3. Tests

- [x] 3.1 e2e: steps numbered and ordered for a member and a steward; linter findings collapsed then shown
- [x] 3.2 e2e: unedited submit records the pre-filled mechanism, present and in favour; Edit override records the new values; no round opens editable; help popover for "Who was present"
- [x] 3.3 Existing specs that fill freeze fields press Edit where a summary is shown
- [x] 3.4 unit: every freeze help id resolves to a non-empty entry in each locale
- [x] 3.5 `pnpm check`, `pnpm lint`, `pnpm test`, the affected e2e specs

## 4. Ship

- [x] 4.1 Patch bump
- [x] 4.2 Archive the change, commit explicit paths, open the PR
