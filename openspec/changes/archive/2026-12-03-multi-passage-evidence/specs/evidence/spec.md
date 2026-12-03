## ADDED Requirements

### Requirement: One piece of evidence can rest on several passages of one document

A member MUST be able to map several paragraphs of the same document to one
clause as a single piece of evidence, each paragraph whole or with its own
excerpt. The evidence MUST have one state, one confirmer and one clause for all
of its parts, and MUST keep its parts in the document's order whatever order
they were chosen in. Mapping MUST be refused for a heading, for the same passage
twice, for passages of two different documents, for more than twelve passages,
and for an excerpt outside its own passage. A passage of another community MUST
be answered as a passage that does not exist. Every part MUST keep the words it
said when it was recorded. A definition drafted from multi-part evidence MUST
contain every part's words in order, continuing one paragraph where a part ends
mid-sentence.

#### Scenario: A paragraph split across two pages
- **WHEN** a member maps the last paragraph of page 2 and the first paragraph of page 3 together to §3.6.2
- **THEN** one confirmed claim for §3.6.2 is recorded, attributed to that member, with both passages in document order

#### Scenario: Chosen out of order
- **WHEN** a member adds the page 3 paragraph first and the page 2 paragraph second
- **THEN** the claim stores the page 2 paragraph as its first part

#### Scenario: Passages from two documents
- **WHEN** a form submits one passage from the bylaws and one from the membership policy
- **THEN** the mapping is refused and nothing is recorded

#### Scenario: A passage from another community among the parts
- **WHEN** a form submits a passage of this community and a passage of another community, by id
- **THEN** the answer is the same as for a passage that does not exist, and nothing is recorded

#### Scenario: The same passage twice
- **WHEN** a form submits the same passage as two parts
- **THEN** the mapping is refused and nothing is recorded

#### Scenario: A member who may not map
- **WHEN** a person without permission to map submits two passages
- **THEN** the mapping is refused and nothing is recorded

#### Scenario: Drafting from a split paragraph
- **WHEN** a member turns that claim into a definition, and the page 2 part ends mid-sentence
- **THEN** the draft holds both parts' words as one paragraph

#### Scenario: Re-mapping replaces the parts
- **WHEN** a member maps the same first passage to the same clause again with a different set of further passages
- **THEN** the one existing claim now holds exactly the passages of the new mapping, and no second claim exists

#### Scenario: Without an AI provider
- **WHEN** the application runs with the `null` provider
- **THEN** mapping several passages together works and reports nothing about a provider

## MODIFIED Requirements

### Requirement: Evidence goes stale rather than disappearing

Evidence MUST become `stale` and remain readable when the passage behind it is
gone — its document destroyed, its file replaced or restored, or the passage
replaced by a re-read. It MUST NOT be deleted or silently repointed, and it MUST
keep a reference to the document it was made about. Evidence that rests on
several passages MUST go stale as a whole and MUST keep every part's words.

When a document's file is replaced, restored or re-read, stale evidence whose
quoted text is identical to a current passage of the same document MUST be offered
to members for re-confirmation against that passage. Evidence that rests on
several passages MUST be offered only when every part's quoted text is identical
to a different current passage of that document, in the same order, and
re-confirming it MUST point every part at its matching passage. Re-confirming MUST be a member's act and MUST
record the new confirmer and time. Where the passage already has evidence for the
same clause, re-confirming MUST confirm that evidence rather than create a second
pairing.

Evidence records the standard version it was claimed against, so that a community
adopting a later version can be told which claims were made about the old one.
Acting on that is part of standard-version migration and is not required here;
what is required now is that the version is recorded rather than reconstructed
later, because it cannot be.

#### Scenario: A document is deleted
- **WHEN** a document and its passages are removed
- **THEN** evidence pointing at those passages becomes `stale`
- **AND** it is still visible, with what it said and who confirmed it

#### Scenario: A claim records what it was claimed against
- **WHEN** evidence is confirmed
- **THEN** it records the community's adopted standard version at that moment

#### Scenario: Stale evidence is re-confirmed
- **WHEN** a member re-confirms stale evidence against the current passage
- **THEN** its state becomes `confirmed` again with the new confirmer and time

#### Scenario: A replaced file still contains the same paragraph
- **WHEN** a document's file is replaced and a new passage has exactly the text of a stale claim's quote
- **THEN** that claim is offered for re-confirmation against the new passage
- **AND** it stays `stale` until a member re-confirms it

#### Scenario: A new scan already suggested the same pairing
- **WHEN** a stale claim for §3.6.2 is re-confirmed against a passage that a later scan already suggested for §3.6.2
- **THEN** the existing pairing becomes `confirmed` by the member
- **AND** no error occurs and no duplicate pairing exists

#### Scenario: A replaced file changed the paragraph
- **WHEN** no current passage has the stale claim's text
- **THEN** the claim is not offered for re-confirmation and stays readable as `stale`

#### Scenario: A multi-part claim whose file was replaced unchanged
- **WHEN** a claim rests on two passages and the replacement file still has both paragraphs word for word
- **THEN** the whole claim goes `stale`, is offered for re-confirmation, and re-confirming points both parts at the new passages

#### Scenario: A multi-part claim with one part changed
- **WHEN** a claim rests on two passages and the replacement file changed one of the two paragraphs
- **THEN** the claim is not offered for re-confirmation and stays readable as `stale` with both parts' words

#### Scenario: A definition keeps naming its source
- **WHEN** a definition was drafted from a document's evidence and that document is later replaced or re-read
- **THEN** the definition still names the document it came from
- **AND** the line links to the passage where one still exists, and otherwise shows the quoted words

#### Scenario: Re-confirming across communities
- **WHEN** a member re-confirms stale evidence of another community, or against another community's passage
- **THEN** the answer is the same as for evidence that does not exist
