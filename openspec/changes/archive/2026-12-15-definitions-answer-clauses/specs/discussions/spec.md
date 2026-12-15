## ADDED Requirements

### Requirement: A discussion stays with the definition it adopted

When a freeze adopts a definition, the discussion MUST be linked to it, so that a
later freeze of the same discussion adopts that definition's next version. A
discussion that produced a decision before this requirement existed MUST be linked
to the definition that decision adopted.

#### Scenario: A thread decides twice
- **WHEN** a discussion on §2.2.4 added "Commercial use", and a later proposal in it is frozen
- **THEN** "Commercial use" gains version 2, and no further definition is created

#### Scenario: A thread from before
- **WHEN** an instance is updated, and a discussion on a clause had already been frozen
- **THEN** the next freeze of that discussion is a new version of the definition it adopted

#### Scenario: A freeze that fails
- **WHEN** a freeze is refused
- **THEN** the discussion is linked to nothing new
