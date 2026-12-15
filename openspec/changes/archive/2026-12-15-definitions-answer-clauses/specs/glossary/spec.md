## MODIFIED Requirements

### Requirement: The glossary shows the standard's term beside the community's own

Every term the standard defines MUST be listed with its own definition, and with
every adopted definition of the community for the term's section that the reader
may read.

#### Scenario: A community has defined a term
- **WHEN** a community has an adopted definition for a term's section
- **THEN** the glossary shows both, and says which is which

#### Scenario: Two definitions for the term's section
- **WHEN** the term's section has two adopted definitions
- **THEN** both are shown, each linking to its own page

#### Scenario: A community has not defined it
- **WHEN** no adopted definition covers a term
- **THEN** the standard's definition is shown alone
- **AND** it says plainly that this community has not defined it

#### Scenario: A term whose mapping is unknown
- **WHEN** no link exists between a term and a section
- **THEN** the standard's definition is shown alone
- **AND** nothing is guessed on the community's behalf

#### Scenario: The standard carries the mapping
- **WHEN** the vendored standard is loaded
- **THEN** its glossary terms name the sections that define them
- **AND** a term naming a section the standard does not have fails the content check
