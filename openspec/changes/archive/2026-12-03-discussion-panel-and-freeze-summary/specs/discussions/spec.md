## ADDED Requirements

### Requirement: The proposal panel is grouped into ordered steps

Once a discussion has a proposal, its panel MUST present the selected version
as numbered steps, in this order: **Read** (the text and its comparison),
**Respond** (the tally, the deadline, the answer form and the open and resolved
objections), **To pass** (only while the round on the version being asked about
is open), **Check** (the linter result) and **Record** (the freeze control,
only for someone who may freeze an open version). Each step MUST have a
heading and a one-line statement of what it is for. Steps MUST be numbered
consecutively from the steps that render, so no number is skipped. The
linter's per-line findings MUST sit inside a disclosure that opens without
JavaScript, while the linter's heading and summary stay visible. The panel MUST
not scroll sideways at 375px.

#### Scenario: A member reads the panel
- **WHEN** a member opens a discussion whose current version has an open round
- **THEN** the panel shows the steps Read, Respond, To pass and Check, numbered 1 to 4, in that order, and no Record step

#### Scenario: A steward reads the panel
- **WHEN** a steward opens the same discussion
- **THEN** the steps are numbered 1 to 5 and the fifth is Record

#### Scenario: No open round
- **WHEN** the version shown has no open round
- **THEN** there is no To pass step and Check is numbered 3

#### Scenario: Objections sit with the responses
- **WHEN** a version has an open objection
- **THEN** the objection is shown inside the Respond step, after the answer form

#### Scenario: Linter findings are one tap away
- **WHEN** a version's linter result has findings
- **THEN** the linter heading and its summary are visible, the findings are collapsed, and opening the disclosure shows them

#### Scenario: On a phone
- **WHEN** the panel is shown at 375px wide
- **THEN** every step is readable and the page does not scroll sideways
