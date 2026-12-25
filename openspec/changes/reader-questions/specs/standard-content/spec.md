## ADDED Requirements

### Requirement: Reader questions are loaded with the standard

The loader MUST serve the reader questions of a clause from the vendored
`specSections.yaml`, in the requested locale, falling back to the default locale
for the whole question when that locale lacks it. A standard without the file
MUST still load, with no questions. The content check MUST fail when a question
or answer is empty, when a `ref` names neither a clause nor a spec section, or
when `good` or `bad` is not a list of non-empty text, naming the question and the
locale.

#### Scenario: A question about nothing
- **WHEN** a question's `ref` is `9.9.9`
- **THEN** `pnpm check:standard` fails, naming the question and the reference

#### Scenario: An empty example
- **WHEN** the German `bad` list of a question contains an empty string
- **THEN** `pnpm check:standard` fails, naming the question and `de`

#### Scenario: A standard without reader questions
- **WHEN** a standard has no `specSections.yaml`
- **THEN** it loads, and no clause has a question
