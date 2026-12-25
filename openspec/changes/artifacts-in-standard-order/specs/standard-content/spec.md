## ADDED Requirements

### Requirement: Artifacts are listed in the order the standard publishes

The loaded standard MUST serve its artifacts by layer and, within a layer, by the
`order` the standard publishes, whatever their order in the vendored file.
Artifacts without a layer MUST come last. Every list of the standard's artifacts
MUST keep that order and MUST NOT depend on the community's language.

#### Scenario: Layer 1
- **WHEN** a member opens the Artifacts list
- **THEN** Layer 1 reads Membership State Registry, Onboarding Protocol, Membership Agreement, Exit & Separation Protocol

#### Scenario: A German community
- **WHEN** a member of a German community opens the Artifacts list
- **THEN** the artifacts are in the same order as for an English community

#### Scenario: What is missing
- **WHEN** the public index names the artifacts still missing
- **THEN** they are named in the standard's order
