## ADDED Requirements

### Requirement: A claim over several passages is one card, found from any of them

A claim that rests on several passages MUST appear as one card, which names
every part's page and paragraph and shows all of their words. Selecting any of
its passages MUST select that card. Each part MUST be highlighted in the
document with its own excerpt. Below 1024 pixels, the queue's view of the page
MUST offer the same gathering of passages as the two-pane layout.

#### Scenario: Selecting the second half
- **WHEN** a member selects the page 3 paragraph that is the second part of a claim
- **THEN** the claim's card is selected, and no hand-map card offers that paragraph again

#### Scenario: Gathering on a phone
- **WHEN** a member at 375 pixels, in the queue's view of the page, taps a paragraph, chooses *Add a passage*, goes to the next page, taps its first paragraph and submits a clause
- **THEN** one claim over both paragraphs is recorded, with no drag and no hover involved
