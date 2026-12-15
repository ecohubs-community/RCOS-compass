# readiness Specification

## Purpose
Covers the two numbers a community sees: readiness as the proportion of answerable MUST clauses satisfied, computed from current rows on every read and reported per layer as well as overall, and compliance as a binary claim over the mandatory artifacts of the core standard.
## Requirements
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

### Requirement: The outward claim is binary and the inward number is not

Compliance MUST be a yes or no over the mandatory artifacts of the core standard,
MUST be false while any MUST-satisfying definition is provisional, MUST be false
while any adopted definition answering a layer whose artifact rule allows no
exception to member access is restricted, and MUST NOT be expressed as a
percentage anywhere it is shown outside the community.

The two MUST be separate shapes rather than one shape read carefully: the inward
figure carries the percentage and the per-layer breakdown, and the outward claim
carries the yes-or-no, the list of what is missing, the standard's version and
the date of the last self-audit. A surface that may only reach the outward shape
MUST NOT be able to render the inward one. The outward claim MUST count
restricted definitions without naming them.

#### Scenario: Most artifacts complete
- **WHEN** a community has completed most but not all mandatory artifacts
- **THEN** compliance is false, and the incomplete artifacts are named

#### Scenario: All artifacts complete but a definition is provisional
- **WHEN** every mandatory artifact is complete and one adopted definition is provisional
- **THEN** compliance is false

#### Scenario: All artifacts complete but a Layer 0 definition is restricted
- **WHEN** every mandatory artifact is complete, nothing is provisional, and an adopted Purpose Charter definition is restricted
- **THEN** compliance is false in `compliance()`, the outward claim and the self-audit
- **AND** the public page says one rule every member must be able to read is restricted, without naming it

#### Scenario: A Layer 3 definition is restricted under an exception
- **WHEN** every mandatory artifact is complete, nothing is provisional, and an adopted Treasury Ruleset definition is restricted under a live transparency exception
- **THEN** compliance is true

#### Scenario: A module is complete and the core is not
- **WHEN** an adopted module reaches 100% while core artifacts are missing
- **THEN** the community still reads as not yet core-compliant
- **AND** the module's figure is never added to the core figure

#### Scenario: The claim is asked for outwardly
- **WHEN** the outward claim is built for a public surface or an export
- **THEN** it contains the binary state, the gap list, the standard's version and the last self-audit date
- **AND** it contains no percentage and no per-layer figure

#### Scenario: A percentage is added to an outward shape
- **WHEN** a readiness figure is placed on anything a public surface renders
- **THEN** the public-surface test fails

### Requirement: Numbers are computed, never stored

Readiness and compliance MUST be computed from the current rows on each read, and
MUST NOT be persisted in a column that could disagree with them.

#### Scenario: A definition is adopted
- **WHEN** readiness is read immediately afterwards
- **THEN** it reflects the new adoption with no recomputation step to run

#### Scenario: A membership changes
- **WHEN** anything unrelated to definitions changes
- **THEN** readiness is unchanged

### Requirement: Readiness is reported per layer as well as overall

Readiness MUST be available for each layer of the standard, computed over that
layer's countable clauses only.

#### Scenario: A layer is fully answered
- **WHEN** every countable clause of one layer is satisfied
- **THEN** that layer reads 100% while the community total does not

#### Scenario: A layer has no countable clauses
- **WHEN** a layer's clauses are all non-countable
- **THEN** it is reported as having nothing to answer rather than as 0%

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

