## MODIFIED Requirements

### Requirement: Every Path item can be started and frozen

Every Path item MUST offer a way to start a discussion that is filed against its
section, whether or not the section owns a countable clause. A discussion started
from a Path item MUST, when frozen, adopt a definition for that item's section
and no other. A section that owns no countable clause MUST still become answered
by that freeze, and its decision MUST cover no clause and change no readiness
count.

#### Scenario: Starting an item whose section owns no countable clause
- **WHEN** a member starts a discussion from "What are we deliberately not, however tempting it becomes?"
- **THEN** the discussion is filed against `purpose-charter.non-goals-and-exclusions`
- **AND** a steward freezing a proposal in it adopts a definition for that section, not for `purpose-charter.primary-purpose`
- **AND** the item leaves the Path, and the readiness count is unchanged

#### Scenario: Starting an item whose section owns clauses
- **WHEN** a member starts a discussion from "Voluntary Exit"
- **THEN** the discussion is filed against that section and against §3.6.1
- **AND** freezing it covers those of §3.6.1, §3.6.2 and §3.6.4 the steward confirmed

#### Scenario: A member of another community
- **WHEN** a member of community B posts a start for a section on community A's URL
- **THEN** the answer is the same as for a community that does not exist

## ADDED Requirements

### Requirement: A partly answered section stays on the Path and says what is open

A section with an adopted definition MUST stay on the Path as one item until every
countable clause it owns is answered. The item MUST name the clauses still open,
and starting it MUST file the discussion against the first of them. An open
discussion MUST be offered on the item only when it is not about a clause or a
definition that is settled already.

#### Scenario: One of three clauses answered
- **WHEN** "Voluntary Exit" is answered for §3.6.1 only
- **THEN** its item is still on the Path and says §3.6.2 and §3.6.4 are open
- **AND** starting it files the discussion against that section and §3.6.2

#### Scenario: A change to the answered part is being discussed
- **WHEN** the only open discussion in that section is about the definition answering §3.6.1
- **THEN** the item still offers to start one on what is open

#### Scenario: The last clause is answered
- **WHEN** a second definition answering §3.6.2 and §3.6.4 is adopted
- **THEN** the item leaves the Path

#### Scenario: An untouched section
- **WHEN** a section has no adopted definition
- **THEN** its item, its place and its reasons are what they were before this requirement
