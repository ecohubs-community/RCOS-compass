## ADDED Requirements

### Requirement: The ordering settings lead with starting points and named levels

The path ordering settings MUST offer the named starting points before any
number, and MUST mark the one whose weights are in use, or say that none is.
The risk-profile and already-going-on inputs MUST be adjustable as named
levels (Off, Low, Normal, High), where Normal is the shipped weight. A weight
that matches no level MUST be shown as custom and MUST be kept unchanged when
the levels are saved. Saving levels that change nothing MUST NOT record a new
weights version. Setting levels MUST leave the dependency and severity weights
as they are, and MUST be refused for anyone without permission to manage
settings, and for a level that does not exist.

#### Scenario: A steward picks a starting point on the settings screen
- **WHEN** a steward chooses "The riskiest gaps for us"
- **THEN** that starting point is marked as in use
- **AND** the risk level shows High

#### Scenario: A steward turns one input down
- **WHEN** a steward sets the already-going-on level to Off and saves
- **THEN** the attention weight is 0 and the other three weights are unchanged

#### Scenario: A custom weight is not overwritten
- **WHEN** the risk weight is 37 and a steward saves the levels changing only attention
- **THEN** the risk weight is still 37

#### Scenario: Saving without a change
- **WHEN** a steward saves the levels already in use
- **THEN** no new weights version and no change-log entry is recorded

#### Scenario: A member tries to set a level
- **WHEN** a member without permission to manage settings sets a level
- **THEN** it is refused and the weights are unchanged

#### Scenario: A level that does not exist
- **WHEN** a level other than Off, Low, Normal, High or custom is submitted
- **THEN** it is refused and the weights are unchanged

### Requirement: The raw weights say what they mean and when they break the order

The raw weights MUST remain visible and editable, and MUST be explained as the
most points that input can add to a question's place. When the active weights
no longer satisfy `defaultsPreserveStructure` against the community's standard,
the settings screen MUST say that a question can now come before one it
depends on, and MUST state the dependency weight needed, computed from the
loaded standard.

#### Scenario: Dependency is turned down too far
- **WHEN** a steward sets the dependency weight to 50 with severity at 10
- **THEN** the settings screen warns that questions can come before the ones they depend on
- **AND** it states the smallest dependency weight that keeps the order
