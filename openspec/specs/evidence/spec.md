# evidence Specification

## Purpose
Covers the claim that a community already has language about a clause: how a person maps a passage to a clause by hand, the states evidence moves through and the human act of confirming it, why confirmed evidence moves no number, how it becomes a definition draft in the community's own words, and why it goes stale rather than disappearing.
## Requirements
### Requirement: A passage is mapped to a clause by a person

The application MUST allow a member to map a passage to a clause by hand, without
any AI provider configured. Manual mapping MUST be a complete path from an
uploaded document to a pre-filled definition draft.

#### Scenario: A member maps a passage themselves
- **WHEN** a member selects a passage and names the clause it answers
- **THEN** evidence is recorded as `confirmed`, attributed to that member
- **AND** no AI provider was involved

#### Scenario: The instance has no AI provider
- **WHEN** the application runs with the `null` provider
- **THEN** upload, extraction, mapping and "turn into a definition" all work
- **AND** nothing in the flow reports an error about a missing provider

#### Scenario: A passage from another community
- **WHEN** a member maps a passage belonging to another community, by id
- **THEN** the answer is the same as for a passage that does not exist

### Requirement: Evidence has a state, and confirming it is a human act

Evidence MUST carry a state of `suggested`, `confirmed`, `dismissed` or `stale`,
and MUST record who confirmed or dismissed it and when. Evidence MUST NOT be
created in `confirmed` state by anything other than a person.

#### Scenario: A suggestion is confirmed
- **WHEN** a member confirms a suggested mapping
- **THEN** its state becomes `confirmed` with that member and the time recorded

#### Scenario: A suggestion is dismissed
- **WHEN** a member dismisses a suggested mapping
- **THEN** its state becomes `dismissed` and it is not offered again
- **AND** the record of the suggestion remains

#### Scenario: A suggestion arrives from a model
- **WHEN** an AI mapping task produces a mapping
- **THEN** the evidence row is created in `suggested` state
- **AND** no mapping reaches `confirmed` without a person confirming it

### Requirement: Evidence is a weaker claim than a definition and moves no number

Confirmed evidence MUST NOT change readiness, artifact completeness, or the
outward compliance claim. It states that a community has language about a clause,
not that the community has defined it.

#### Scenario: A community confirms mappings for clauses it has not defined
- **WHEN** a member confirms evidence for twenty clauses with no adopted definitions
- **THEN** readiness is unchanged
- **AND** the compliance claim is unchanged

#### Scenario: A community sees what it already has
- **WHEN** confirmed evidence exists
- **THEN** the count of clauses with existing language is shown separately from readiness
- **AND** it is not presented as progress toward compliance

### Requirement: Evidence can become a definition draft in the community's own words

Confirmed evidence MUST offer to pre-fill a definition draft with the passage's
text. The result MUST be a draft, and MUST enter the ordinary discuss-propose-
freeze path rather than becoming an adopted definition.

#### Scenario: A member turns evidence into a definition
- **WHEN** a member chooses "turn this into a definition" on confirmed evidence, and the clause's section has no definition
- **THEN** a draft is created for the clause's section, pre-filled with the passage text
- **AND** the definition is not adopted and moves no number until it is frozen

#### Scenario: An adopted definition already answers the clause
- **WHEN** an adopted definition answers the evidence's clause
- **THEN** the passage's text is offered as a proposal to change it
- **AND** the adopted definition is unchanged until a freeze

#### Scenario: The section has a definition that does not answer the clause
- **WHEN** the section's adopted definition answers §2.2.3 and the evidence is for §2.2.4
- **THEN** a discussion about §2.2.4 is opened with the passage's text as its proposal, linked to no definition
- **AND** the steward chooses at the freeze whether to add or overwrite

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

### Requirement: A suggestion carries a reason, and may point at part of its passage

Evidence suggested by a model MUST carry a reason: a short plain-text sentence on
what the passage covers of the clause and what it leaves out. Evidence MAY carry
an excerpt range, which MUST lie within the passage text. A reason MUST be shown
as text in place of any strength label, and a confidence value MUST NOT reach any
screen.

#### Scenario: A suggestion is shown
- **WHEN** a member views a suggestion that has a reason
- **THEN** the reason is shown as plain text
- **AND** no confidence value or strength label is shown or present in the page data

#### Scenario: A suggestion from before reasons existed
- **WHEN** a member views a suggestion with no reason
- **THEN** it is shown without a reason line and nothing reports an error

#### Scenario: A person maps a selected part of a passage
- **WHEN** a member selects part of a paragraph's text and maps it to a clause
- **THEN** the evidence records that range as its excerpt

#### Scenario: An excerpt range outside the passage
- **WHEN** a mapping is submitted with an excerpt range beyond the passage text
- **THEN** it is refused and no evidence is written

### Requirement: Changing a suggestion's clause is one human act

A member MUST be able to answer a suggestion with a different clause. Doing so
MUST, in one transaction, make the suggestion `dismissed` and make the chosen
clause for the same passage `confirmed` by that member, reusing an existing
pairing row if there is one. The model's pairing MUST remain on record.

#### Scenario: A member corrects the clause
- **WHEN** a member changes a suggestion for §3.3.2 to §3.6.2
- **THEN** the §3.3.2 suggestion is `dismissed`
- **AND** evidence for that passage and §3.6.2 is `confirmed` by that member

#### Scenario: The chosen pairing was dismissed earlier
- **WHEN** the passage and the chosen clause already have a `dismissed` row
- **THEN** that row becomes `confirmed` by the member and no second row is created

#### Scenario: The chosen clause does not exist
- **WHEN** a member changes a suggestion to a reference that is not in the community's adopted standard
- **THEN** it is refused and the suggestion is still `suggested`

#### Scenario: A member without the permission
- **WHEN** a member without `mapping.confirm` changes a suggestion's clause
- **THEN** it is refused and nothing changes

#### Scenario: Evidence from another community
- **WHEN** a member changes the clause of evidence belonging to another community, by id
- **THEN** the answer is the same as for evidence that does not exist

### Requirement: A passage can be dismissed as not governance

A member MUST be able to dismiss every open suggestion on a passage at once. Every
`suggested` row on the passage MUST become `dismissed`, and no `confirmed` row may
change.

#### Scenario: A passage the model misread
- **WHEN** a member marks a passage with two open suggestions as not governance
- **THEN** both suggestions are `dismissed`, attributed to that member

#### Scenario: A passage that also has a confirmed claim
- **WHEN** a passage has one confirmed claim and one open suggestion and is marked not governance
- **THEN** the open suggestion is `dismissed` and the confirmed claim is unchanged

#### Scenario: A passage from another community
- **WHEN** a member marks a passage belonging to another community, by id
- **THEN** the answer is the same as for a passage that does not exist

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

