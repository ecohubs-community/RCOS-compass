## ADDED Requirements

### Requirement: Every adopted definition of a section is rendered, and open clauses are named

A rendered artifact MUST carry, under each section, every adopted definition the
audience may read, each with its name when it has one, the clauses it answers and
its own decision. Where a section shows a text and a countable clause of it is
answered by no adopted definition, the rendering MUST name that clause as not
decided yet. It MUST NOT show a count or a percentage.

#### Scenario: Two definitions
- **WHEN** an artifact whose section has two adopted definitions is exported, published and mirrored
- **THEN** the Markdown, the PDF, the public page and the mirrored file all carry both texts with their decisions

#### Scenario: An open clause
- **WHEN** §2.2.5 is answered by nobody and the section's other clauses are
- **THEN** each of them says §2.2.5 is not decided yet

#### Scenario: Only one of two is public
- **WHEN** one definition of a section is public and the other is not
- **THEN** the public page shows the public one, and neither the text nor the name of the other
- **AND** it does not call the clauses the other answers undecided
