## MODIFIED Requirements

### Requirement: Each artifact has a page listing its required sections and what answers them

The system SHALL provide one page per artifact of the community's adopted
standard. The page MUST list the artifact's required sections in the standard's
order, and for each MUST show its section reference, its name, and every
definition in this community answering it, or that none exists yet. Each
definition MUST show its name, the clauses it answers, its derived status, and
whether it is provisional. A section with an adopted definition and a countable
clause nobody answers MUST say how many of its required clauses are answered and
which are open, and MUST link to the open discussion about them or, when there is
none, offer a member who may start discussions a way to start one on the first
open clause. The page MUST be readable by any member and MUST NOT
be reachable for another community's artifact.

#### Scenario: A member opens an artifact
- **WHEN** a member opens the Membership Charter's page
- **THEN** every section the charter requires is listed in the standard's order
- **AND** each shows the definitions answering it, or "no definition yet"

#### Scenario: A section with two definitions
- **WHEN** one definition answers §2.2.3 and another §2.2.4, and the section also owns §2.2.5
- **THEN** both are listed under the section with their clauses
- **AND** the section says 2 of 3 required clauses are answered and §2.2.5 is open

#### Scenario: What is open is being discussed already
- **WHEN** §2.2.3 is answered and a discussion on §2.2.4 is open
- **THEN** the section links to that discussion instead of offering to start another

#### Scenario: A provisional answer is marked
- **WHEN** a section is answered by a provisional definition
- **THEN** that definition's row says provisional

#### Scenario: The list links here
- **WHEN** a member follows "Open" on the Artifacts list
- **THEN** they arrive on that artifact's page, not the Standard browser

#### Scenario: Another community's artifact
- **WHEN** a member of one community requests an artifact page under another community's address
- **THEN** the response is not found

#### Scenario: An artifact key the standard does not have
- **WHEN** the page is requested for a key that is not an artifact of the adopted standard
- **THEN** the response is not found

### Requirement: The page says what is blocking completeness

The artifact page SHALL list what stands between the artifact and complete or
compliant: each required section with no adopted definition, each required section
with open clauses, naming them, each definition that is provisional, each
definition that is restricted in a layer whose artifact rule allows no exception
to member access, and each adopted definition whose discussion has an open
proposal. Each item MUST link to the place it can be acted on, unless the reader
may not open it. A complete artifact with none of these MUST show no blockers.

#### Scenario: Missing and provisional answers are listed
- **WHEN** one section has no definition and one is answered provisionally
- **THEN** both appear as blockers, each linking to where it is worked on

#### Scenario: A partly answered section
- **WHEN** a section's §2.2.5 is answered by nobody and its other clauses are
- **THEN** the section is listed as a blocker naming §2.2.5

#### Scenario: A hidden Layer 0 rule
- **WHEN** every Purpose Charter section is answered and one definition is restricted
- **THEN** that section is listed as a blocker, because it costs compliance

#### Scenario: A complete artifact
- **WHEN** every authored section is answered and none is provisional
- **THEN** no blockers are listed

### Requirement: The artifact page shows the adopted text

The artifact page MUST show the adopted text of every adopted definition of each
section, rendered by the same renderer the public page and the export use, for the
audience of the member reading it, so a definition they may not read is not shown
to them. Text MUST be rendered as safe markdown and never as raw HTML. A section
with no adopted definition MUST show no text.

#### Scenario: A member reads what was decided
- **WHEN** the Purpose Charter's Primary Purpose has an adopted definition and a member opens the Purpose Charter
- **THEN** the page shows that definition's adopted text under the section's name

#### Scenario: Two texts in one section
- **WHEN** a section has two adopted definitions
- **THEN** both texts are shown under the section, the named one under its name

#### Scenario: A restricted definition
- **WHEN** a section is answered by a definition restricted to stewards and a member opens the page
- **THEN** its text is not shown to the member

#### Scenario: Markup in the text
- **WHEN** an adopted text contains an HTML tag
- **THEN** the tag renders as words
