## MODIFIED Requirements

### Requirement: The platform writes the Ratification Record

For a section the standard marks as filled from a decision, the application MUST
render the record from the decision that completed the artifact, MUST NOT ask a
community to write it, and MUST NOT count it toward artifact completeness.

#### Scenario: An artifact is adopted
- **WHEN** a community adopts an artifact
- **THEN** its Ratification Record shows that decision's reference, date, mechanism and tally

#### Scenario: The last clause completes the artifact
- **WHEN** a section's last open clause is answered by a second definition, and every other section was already answered
- **THEN** the Ratification Record is that second definition's decision

#### Scenario: A further definition in a finished artifact
- **WHEN** another definition is added to a section that was already answered
- **THEN** the Ratification Record does not change

#### Scenario: The community's queue of work
- **WHEN** the outstanding sections for an artifact are listed
- **THEN** no Ratification Record appears among them

#### Scenario: An artifact with every authored section answered
- **WHEN** every required section of a mandatory artifact is answered
- **THEN** the artifact is complete, even though nobody wrote its Ratification Record

## ADDED Requirements

### Requirement: The steward confirms which clauses an adopted text answers

A freeze that adopts a definition for a section MUST record as answered exactly
the clauses the steward confirmed, and no other. The freeze form MUST list the
clauses the section owns, each with its reference, whether it is required, its
text, and the name of any other adopted definition answering it. For a new
definition no clause MUST be preselected; for a new version the clauses the
definition already answers MUST be. When the section owns a countable clause, a
freeze confirming none MUST be refused. The list MUST be visible without pressing
Edit and MUST work without JavaScript, where a definition chosen to be
overwritten cannot be preselected for: the form MUST then say to tick again what
that definition answers today.

#### Scenario: One of three
- **WHEN** a steward ticks §2.2.3 only and records the decision
- **THEN** the decision and the definition are recorded as answering §2.2.3 and nothing else

#### Scenario: Nothing is claimed by default
- **WHEN** a steward opens the freeze for a section with no definition
- **THEN** no clause is ticked

#### Scenario: A new version starts from the last one
- **WHEN** a steward opens the freeze in a discussion about a definition answering §2.2.3
- **THEN** §2.2.3 is ticked, and §2.2.4 and §2.2.5 are not

#### Scenario: No clause confirmed
- **WHEN** a steward records a decision for a section owning countable clauses with none ticked
- **THEN** it is refused with a message saying to tick at least one, and no decision, version or reference number is created

#### Scenario: A clause of another section
- **WHEN** a submitted freeze names a clause the section does not own
- **THEN** it is refused and nothing is recorded

#### Scenario: A section that owns no countable clause
- **WHEN** a steward freezes a proposal for "Non-Goals and Exclusions"
- **THEN** no clause is asked for, and the decision records none

#### Scenario: A local definition
- **WHEN** a steward freezes a proposal about a local definition
- **THEN** no clause is asked for, and no number moves

### Requirement: A freeze adds a definition or overwrites one, as the steward chose

The freeze form MUST ask whether to add another definition or to overwrite an
existing one with a new version, when the discussion is about a section or clause
and that section already has an adopted definition. It MUST name each existing
definition with the clauses it answers. Adding MUST be preselected and MUST ask for a
name. Adding MUST leave the existing definitions, their decisions and their
clauses in force and unchanged. A freeze that arrives without this choice MUST be
refused, and so MUST one whose form was opened before what it would replace last
changed. A discussion about a definition MUST adopt that definition's next version
without asking.

#### Scenario: Adding
- **WHEN** "Explicitly Out of Scope" has an adopted text for §2.2.3, and a steward adds another named "Commercial use" for §2.2.4
- **THEN** both are adopted, the first keeps its version and its decision stays active
- **AND** "Commercial use" is version 1 of its own definition

#### Scenario: Overwriting
- **WHEN** the steward instead chooses to overwrite the existing text
- **THEN** it gains a new version, and its previous decision is marked superseded

#### Scenario: Adding without a name
- **WHEN** a steward chooses to add and gives no name, or one the section already uses
- **THEN** it is refused with a message about the name, and nothing is recorded

#### Scenario: The choice is missing
- **WHEN** the first definition is adopted by someone else after the form was opened, and the form is submitted without the choice
- **THEN** it is refused with a message asking to choose, and nothing is recorded

#### Scenario: Something was adopted while the form was open
- **WHEN** the definition a freeze would continue or overwrite gains a version, or the discussion adopts its first one, between opening the form and submitting it
- **THEN** it is refused with a message saying so, nothing is recorded, and the form shows what is adopted now

#### Scenario: A proposal arrives while the form is open
- **WHEN** a freeze opened for one version is refused, and a later version was proposed in the meantime
- **THEN** the form still records the version it was opened for

#### Scenario: A definition from elsewhere
- **WHEN** a submitted freeze names a definition of another section or another community to overwrite
- **THEN** the answer is not found, and nothing is recorded

#### Scenario: The first definition of a section
- **WHEN** the section has no definition yet
- **THEN** nothing is asked, and the definition takes the section's name
