## MODIFIED Requirements

### Requirement: Readiness counts answerable MUST clauses and nothing else

Readiness MUST be the proportion of countable clauses that are satisfied, where a
countable clause is a MUST clause the standard says is answered by a section.
Clauses the standard marks as satisfied by the platform or as not a definition
MUST be excluded from both the numerator and the denominator, and the denominator
MUST be computed from the loaded standard rather than written down.

A clause is satisfied only by an adopted definition recorded as answering it, and
counts once however many do. Confirmed evidence — the claim that a community has
language about a clause somewhere in a document it uploaded — MUST NOT satisfy a
clause, and MUST NOT appear in either part of the fraction.

#### Scenario: A community answers a clause
- **WHEN** a definition answering one countable clause gains an adopted version
- **THEN** readiness rises by exactly one clause's worth

#### Scenario: A text answers one of a section's three clauses
- **WHEN** a definition in "Explicitly Out of Scope" is adopted as answering §2.2.3 only
- **THEN** §2.2.3 is satisfied, and §2.2.4 and §2.2.5 are not

#### Scenario: Two definitions answer one clause
- **WHEN** a second definition answering an already satisfied clause is adopted
- **THEN** the number of satisfied clauses does not change

#### Scenario: A non-countable clause is examined
- **WHEN** readiness is computed
- **THEN** clauses dispositioned satisfied-by-platform or not-a-definition appear in neither part of the fraction

#### Scenario: A community answers everything answerable
- **WHEN** every countable clause is satisfied
- **THEN** readiness is 100%

#### Scenario: A definition is past its review date
- **WHEN** an adopted definition's review date has passed
- **THEN** it still counts as satisfied
- **AND** it is reported as needing review

#### Scenario: A community confirms evidence for a clause it has not defined
- **WHEN** evidence for a countable clause is confirmed and no definition is adopted for it
- **THEN** readiness does not move
- **AND** the outward compliance claim does not move

### Requirement: An artifact is complete when its authored sections are answered

Artifact completeness MUST count only sections the standard marks as authored, and
MUST ignore local definitions attached to the artifact. A section MUST count as
answered only when every countable clause it owns is answered by an adopted
definition. A section that owns no countable clause MUST count as answered when it
has an adopted definition.

#### Scenario: Every authored section is answered
- **WHEN** every required section of an artifact is answered
- **THEN** the artifact is complete

#### Scenario: A section is answered by two definitions together
- **WHEN** one adopted definition answers §2.2.3 and another answers §2.2.4 and §2.2.5
- **THEN** "Explicitly Out of Scope" is answered

#### Scenario: A section is partly answered
- **WHEN** the only adopted definition of a section answers one of its three countable clauses
- **THEN** the section is not answered, the artifact is incomplete, and the outward claim names that artifact as missing

#### Scenario: A section that owns no countable clause
- **WHEN** a section owning no countable clause has an adopted definition
- **THEN** it is answered

#### Scenario: An artifact carries local additions
- **WHEN** local definitions are attached to a complete artifact
- **THEN** it stays complete

#### Scenario: One authored section is missing
- **WHEN** a single required section has no adopted definition
- **THEN** the artifact is incomplete, and the missing section is named

## REMOVED Requirements

### Requirement: One definition answers a clause, and the database says so
**Reason**: RCOS does not ask for it, and it forced a community to merge separate rules into one text or lose one. A clause may now be answered by several definitions.
**Migration**: Coverage rows are kept as they are. Only the unique key changes, from one row per clause to one row per definition and clause.

## ADDED Requirements

### Requirement: Coverage records which definitions answer a clause

Clause coverage MUST be materialised as one row per definition and clause,
replaced for a definition when a version of it is adopted, so "where did you
define this?" names every definition that answers the clause. Adopting one
definition MUST NOT change what another is recorded as answering.

#### Scenario: A second definition answers an answered clause
- **WHEN** a definition answering §2.2.4 is adopted while another already answers it
- **THEN** both are recorded as answering §2.2.4, and the first one's other clauses are unchanged

#### Scenario: A new version answers fewer clauses
- **WHEN** a new version of a definition is adopted as answering §2.2.3, and the previous one answered §2.2.3 and §2.2.4
- **THEN** it is recorded for §2.2.3 only
- **AND** §2.2.4 is unanswered unless another adopted definition answers it

#### Scenario: A cross-reference
- **WHEN** a section references a clause another section owns
- **THEN** no coverage row is created for it, and readiness is unchanged

#### Scenario: An instance is updated
- **WHEN** an instance with adopted definitions is updated to this version
- **THEN** readiness, the number of complete artifacts and the outward claim are what they were before
