# artifact-detail Specification

## Purpose
One page per artifact: the sections it asks for and what answers each, its
completeness for members as counts and a share of sections (never on a public
page, never worded as compliance), what stands in the way, and its publication,
which is itself a recorded decision. From `provenance-ui` (2026-10-02).
## Requirements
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

### Requirement: Local additions are shown apart and never counted

The artifact page SHALL show the community's local definitions attached to this
artifact in a separate block, labelled as the community's own. They MUST NOT
contribute to the artifact's completeness or to any readiness or compliance
figure.

#### Scenario: A local addition is shown
- **WHEN** the community has an adopted local definition attached to this artifact
- **THEN** it appears in the local additions block, labelled local

#### Scenario: A local addition does not move completeness
- **WHEN** a local definition is added to an artifact that has 5 of 8 required sections answered
- **THEN** the page still reports 5 of 8

### Requirement: Completeness is shown as counts and, to members, a percentage of sections

The artifact page and the Artifacts list SHALL state how many of an artifact's
required, community-authored sections are answered, as a count of a total, and
the share of them as a percentage, with one visual segment per section on the
page. The percentage MUST be worded as sections answered and MUST NOT be worded
as compliance. It MUST NOT appear on any public page or in the outward claim.
The count MUST equal the one readiness uses for the same artifact.

#### Scenario: Counts and share are shown
- **WHEN** five of eight authored sections are answered
- **THEN** the page says 5 of 8 sections answered, 62%, and shows eight segments, five filled

#### Scenario: Never worded as compliance
- **WHEN** the page or the list is rendered in any state
- **THEN** no "% compliant" appears

#### Scenario: Not on the public page
- **WHEN** the artifact is published
- **THEN** its public page shows no percentage

#### Scenario: Sections the community does not write are not counted
- **WHEN** an artifact includes a section filled from a decision or kept as an instance record
- **THEN** that section is listed but not counted in the total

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

### Requirement: The page shows publication state and history, and a steward can publish from it

The artifact page SHALL show whether the artifact is published to the world and
list its publication history — each publication and withdrawal with who did it
and when — from the decisions that recorded them. A steward MUST be able to publish the artifact
from the page through the same operation the publishing settings use. A member
MUST NOT be offered or permitted the publish action.

#### Scenario: History is read from the register
- **WHEN** an artifact was published, withdrawn and published again
- **THEN** all three are listed, newest first, each attributed and each linking to its decision

#### Scenario: Publishing writes a decision
- **WHEN** a steward publishes the artifact
- **THEN** the register gains a decision with the next reference, recording the publication, its actor and its time

#### Scenario: Publishing what is already published
- **WHEN** a steward publishes an artifact that is already world-visible
- **THEN** nothing changes and no decision is written

#### Scenario: A steward publishes
- **WHEN** a steward publishes the artifact from its page
- **THEN** it is published exactly as it would be from the publishing settings
- **AND** a new history entry appears

#### Scenario: A member cannot publish
- **WHEN** a member submits the publish action directly
- **THEN** it is refused and nothing is published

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

