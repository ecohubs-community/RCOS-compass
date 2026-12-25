## MODIFIED Requirements

### Requirement: Example answers are labelled as examples and say where they came from

A Path item MAY show example answers. Every example MUST be presented as an
example and not a recommendation, and MUST say whether it was written for Compass
or taken from the standard's template. Template examples MUST be the template's
own "e.g." placeholders that read as a sentence on their own — in the default
locale, starting with a capital letter that is not the "e.g." itself and ending
with a full stop — shown in the community's locale. Fragments of a table row, and
placeholders that continue a sentence only the template holds, MUST NOT be shown
as examples.

#### Scenario: Voluntary exit
- **WHEN** a member opens the examples for "Voluntary Exit"
- **THEN** a full example answer written for Compass is shown, labelled as such
- **AND** the template's "Time-to-revocation of access (e.g. within 24 hours of confirmation)." is shown, labelled as from the RCOS template

#### Scenario: A table fragment
- **WHEN** a section's template placeholder is "e.g. Finance Steward"
- **THEN** it is not shown as an example

#### Scenario: A table cell that ends with a full stop
- **WHEN** the obligations table of "Member Obligations" has the placeholder "e.g. 8 hours per month."
- **THEN** it is not shown as an example
- **AND** "Obligation 1, e.g. contribute to the community in at least one recognized category." is

#### Scenario: The rest of a sentence the template starts
- **WHEN** a placeholder reads "how, e.g. in writing or in person, with a support person; minimum response window, e.g. 30 days."
- **THEN** it is not shown as an example

### Requirement: What to cover is shown where the answer is written

A discussion and a definition that answer a section MUST show that section's
sub-questions and examples, when it has any. In a discussion the guidance MUST
start collapsed and open with one activation, by keyboard and by touch. It MUST
work without JavaScript.

#### Scenario: In a discussion
- **WHEN** a member opens the "Voluntary Exit" discussion and opens "What to cover"
- **THEN** the sub-questions and the examples are shown

#### Scenario: Every section a community writes has guidance
- **WHEN** the vendored standard is loaded
- **THEN** every authored section has at least two sub-questions
- **AND** every authored section has at least one example, except "Safeguards and Failure Modes", for which RCOS-Core 0.1 publishes none

#### Scenario: A section without an example
- **WHEN** a member opens "What to cover" for "Safeguards and Failure Modes"
- **THEN** its sub-questions are shown, and no empty list of examples

#### Scenario: A discussion about nothing in the standard
- **WHEN** a member opens a discussion that names no clause, section or definition
- **THEN** no "What to cover" control is shown

#### Scenario: Without JavaScript
- **WHEN** a member with scripts disabled opens "What to cover"
- **THEN** it opens

## ADDED Requirements

### Requirement: Instructions say which document they were written for

Where the standard's instructions for a section are shown, the application MUST
say that they were written for the RCOS template, that the template is not shown,
and that the standard's own text is in the clauses quoted with them. The
instructions themselves MUST be shown as published.

#### Scenario: Instructions about text that is not on the screen
- **WHEN** a member opens "What to define here" for "Voluntary Exit", which begins "The first two points come from the standard; keep them."
- **THEN** a note says the text was written for the RCOS template and that the standard's own text is in the clauses above
