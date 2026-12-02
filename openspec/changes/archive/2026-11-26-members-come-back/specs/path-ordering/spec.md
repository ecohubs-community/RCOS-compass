## MODIFIED Requirements

### Requirement: An item's stated reason comes from the same computation as its rank

The sentence explaining why an item is where it is MUST be derived from the
contributions that placed it. It MUST NOT be written or stored separately. A
reason that counts clauses MUST say that it counts required clauses, so it never
contradicts the list of references shown beside it.

#### Scenario: The risk profile moved something up
- **WHEN** an item ranks highly because of the community's risk profile
- **THEN** its reason names the risk profile as the cause

#### Scenario: Nothing is blocking an item
- **WHEN** an item has no unanswered dependencies
- **THEN** its reason says so, rather than inventing another cause

#### Scenario: The weights change
- **WHEN** a weight is changed so that a different input dominates
- **THEN** the item's reason changes with its position

#### Scenario: A section owns optional clauses as well as required ones
- **WHEN** a section owns two required clauses and one that is not required
- **THEN** its reason says it answers 2 required clauses, while its references list all three
