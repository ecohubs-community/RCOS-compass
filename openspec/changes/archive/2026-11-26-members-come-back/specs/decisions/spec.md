## ADDED Requirements

### Requirement: The freeze form suggests the decision type from the layer

The freeze form MUST preselect the decision type `constitutional` when the
discussion's section belongs to a Layer 0 artifact, citing RCOS §8.1.4, and
`operational` otherwise, including for a local definition. The steward MUST be
able to choose any type, and the decision MUST record the type submitted. The
type names MUST come from the message registry.

#### Scenario: Primary Purpose
- **WHEN** a steward opens the freeze on a discussion of the Purpose Charter's Primary Purpose
- **THEN** "Constitutional" is selected and the form cites RCOS §8.1.4

#### Scenario: A Layer 3 section
- **WHEN** a steward opens the freeze on a discussion of a Layer 3 section
- **THEN** "Operational" is selected

#### Scenario: The steward chooses otherwise
- **WHEN** a steward selects "Strategic" on a Layer 0 discussion and records the decision
- **THEN** the decision is recorded as strategic
