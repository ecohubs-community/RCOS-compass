## ADDED Requirements

### Requirement: The freeze form shows what is already known, and can be changed

The freeze form MUST show the values it is pre-filled with (title, decision
type, mechanism, threshold, number present, in favour, and who was present with
who may be named) as read-only label and value pairs, with an Edit control that
reveals the editable fields for every one of them. Submitting without pressing
Edit MUST send every pre-filled value, so the decision records exactly what the
summary showed. The review date and rationale MUST remain editable fields. The
form MUST open with its fields editable when the title or the mechanism has no
value, after a submission was refused, and when it renders without JavaScript.

#### Scenario: Recording what was shown
- **WHEN** a steward opens the freeze on a version one member consented to, and records the decision without pressing Edit
- **THEN** the decision records the shown mechanism, 1 present and 1 in favour, with that member as present

#### Scenario: Overriding a value
- **WHEN** a steward presses Edit, changes the mechanism and the number present, and records the decision
- **THEN** the decision records the values the steward entered

#### Scenario: Nothing known about the mechanism
- **WHEN** a steward opens the freeze on a version nobody responded to
- **THEN** the mechanism field is shown editable, without pressing Edit

#### Scenario: Without JavaScript
- **WHEN** a steward with JavaScript disabled opens the discussion with `?freeze=1`
- **THEN** every field is editable and submitting records the decision

### Requirement: Every freeze field explains itself

Each field of the freeze form MUST carry a help control whose copy comes from
the translated message registry and says what the field is for and what to
fill in. The help for who was present MUST say that outside the community a
decision shows counts rather than names, and that a person is named there only
when they consented and the community's publishing setting allows names. The
help control MUST NOT change a field's accessible name.

#### Scenario: Help on a field
- **WHEN** a steward presses the help control beside "Mechanism"
- **THEN** a popover explains what the mechanism is and what to write

#### Scenario: What being named means
- **WHEN** a steward opens the help for "Who was present"
- **THEN** it says names appear outside the community only with that person's consent and the community's setting

#### Scenario: The label is unchanged
- **WHEN** the editable form is shown
- **THEN** the mechanism input is still labelled "Mechanism"
