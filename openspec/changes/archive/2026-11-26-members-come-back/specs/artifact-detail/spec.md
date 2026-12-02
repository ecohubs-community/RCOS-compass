## ADDED Requirements

### Requirement: The artifact page shows the adopted text

The artifact page MUST show the adopted text of each answered section, rendered
by the same renderer the public page and the export use, for the audience of the
member reading it, so a definition they may not read is not shown to them. Text
MUST be rendered as safe markdown and never as raw HTML. A section with no
adopted definition MUST show no text.

#### Scenario: A member reads what was decided
- **WHEN** the Purpose Charter's Primary Purpose has an adopted definition and a member opens the Purpose Charter
- **THEN** the page shows that definition's adopted text under the section's name

#### Scenario: A restricted definition
- **WHEN** a section is answered by a definition restricted to stewards and a member opens the page
- **THEN** its text is not shown to the member

#### Scenario: Markup in the text
- **WHEN** an adopted text contains an HTML tag
- **THEN** the tag renders as words

### Requirement: The Artifacts list counts required artifacts

The Artifacts list MUST state how many of the standard's mandatory artifacts are
complete, as a count of the mandatory total, and this count MUST equal the one
shown in the community sidebar. Optional artifacts MUST be counted separately and
MUST NOT appear in the required total. The list's explanation MUST say that the
per-artifact share measures sections answered, and MUST NOT say that nothing on
the page is a percentage.

#### Scenario: The list and the sidebar agree
- **WHEN** three mandatory artifacts are complete in a standard with 21 mandatory artifacts and one optional one
- **THEN** the list says 3 of 21 required artifacts are complete, and so does the sidebar
