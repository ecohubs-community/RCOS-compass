## MODIFIED Requirements

### Requirement: A definition answers one section, or nothing at all

A definition MUST carry a scope of `standard` or `local`. A `standard` definition
MUST name exactly one section of an adopted standard, and answers the clauses of
that section a steward confirmed for it. A section MAY hold several. A `local`
definition MUST NOT name a section.

#### Scenario: A second definition for the same section
- **WHEN** a definition is created for a section that already has one, with a name of its own
- **THEN** it is stored beside the first, which is unchanged

#### Scenario: A community writes many local definitions
- **WHEN** several local definitions are created in one community
- **THEN** all are stored, because none of them names a section

#### Scenario: A local definition names a section
- **WHEN** a definition with scope `local` is given a section key
- **THEN** it is refused

### Requirement: A definition has one derived status, shown the same everywhere

The system SHALL derive a definition's status from its facts — whether a version
is adopted, whether a draft exists, whether a discussion on it is open, whether a
consent round on it is open, and whether its review date has passed — as one of
`not_started`, `drafting`, `in_discussion`, `in_vote`, `adopted` or
`needs_review`. The definition page, the definitions index and the Standard
browser MUST show the same status for the same definition. An adopted definition
with an open discussion MUST remain `adopted`, marked as under discussion.
Provisional MUST remain a separate flag. A section with an adopted definition and
a countable clause nobody answers MUST NOT be shown as adopted; it MUST say how
many of its required clauses are answered.

#### Scenario: A draft with no discussion
- **WHEN** a definition has a draft and no adopted version and no open discussion
- **THEN** its status is drafting

#### Scenario: A round is open
- **WHEN** a consent round on its current proposal is open
- **THEN** its status is in vote

#### Scenario: Adopted and being rediscussed
- **WHEN** an adopted definition has an open discussion proposing a change
- **THEN** its status is adopted, marked as under discussion, not drafting

#### Scenario: A discussion about a clause it does not answer
- **WHEN** a discussion is open on §2.2.4 and an adopted definition answers only §2.2.3
- **THEN** that definition is not marked as under discussion

#### Scenario: Review date passed
- **WHEN** an adopted definition's review date is in the past
- **THEN** its status is needs review

#### Scenario: A partly answered section
- **WHEN** a section's only adopted definition answers one of its three required clauses
- **THEN** the definition is shown as adopted, and the section as "1 of 3 required clauses answered"

#### Scenario: The same everywhere
- **WHEN** one definition is shown on its page, in the index and in the Standard browser
- **THEN** all three show the same status

### Requirement: The definition page shows how the community got here

The definition page SHALL show, beside the text: the discussions about it with
their message counts, the open proposal if any, the decision behind the adopted
version (reference, mechanism, tally, date decided, review date, and whether
provisional), its earlier versions, related definitions, confirmed evidence for
the clauses of its section, the clauses it answers, and the other definitions of
the same section. Discussions about it MUST include those linked to it, and those
about its section that are linked to no definition, except one about a countable
clause this adopted definition does not answer. A discussion linked to another
definition MUST NOT be listed. Proposing a change to an adopted definition MUST
lead to a discussion linked to it. Nothing from another community MUST appear.

#### Scenario: The decision is shown
- **WHEN** a member opens an adopted definition
- **THEN** the column shows its decision reference, mechanism, tally, decided date and review date
- **AND** the reference links to the register entry

#### Scenario: A thread opened on the clause is found
- **WHEN** a discussion was opened on a clause before the definition answering it existed
- **THEN** that discussion is listed on the definition's page

#### Scenario: A thread started from the Path is found
- **WHEN** a discussion was started from the Path item for a section that owns no clause, and frozen
- **THEN** that discussion is listed on the definition it created

#### Scenario: Two definitions of one section
- **WHEN** two discussions each adopted a definition in the same section
- **THEN** each definition's page lists its own discussion and not the other's
- **AND** each page names the other definition and the clauses it answers

#### Scenario: A thread on a clause this section only references
- **WHEN** a discussion answers another section that cites one of this definition's clauses
- **THEN** it is not listed on this definition's page

#### Scenario: A thread matched both ways is listed once
- **WHEN** a discussion is linked to the definition and also to a clause it answers
- **THEN** it appears once

#### Scenario: Not yet adopted
- **WHEN** a definition has no adopted version
- **THEN** the column shows its discussions and open proposal and says no decision yet, rather than an empty block

#### Scenario: Another community's discussion
- **WHEN** another community has a discussion on the same clause key
- **THEN** it does not appear

### Requirement: Related definitions come from the standard's own references

The definition page SHALL list related definitions derived from the clauses the
standard marks as referencing or depended on by the clauses of this definition's
section, resolved to every definition of those sections in this community that the
reader may see. A related section with no definition yet MUST be shown as not
written yet, linking to its clause.

#### Scenario: A referenced clause is answered
- **WHEN** a clause this definition's section owns is referenced by a section with a definition
- **THEN** that definition is listed as related

#### Scenario: A related section with two definitions
- **WHEN** a related section has two definitions
- **THEN** both are listed, each by its name

#### Scenario: A related section is not answered
- **WHEN** a related clause's section has no definition yet
- **THEN** it is listed as not written yet, linking to the clause

### Requirement: Definitions have an index of their own

The system SHALL provide a definitions index listing every definition in the
community — answering the standard and local — with its name, its artifact, the
references of the clauses it answers, current version, derived status, provisional
flag and when it last changed and by whom. One that has never been adopted MUST
show its section's references. The index MUST offer filters by status, by
artifact, *needs my attention* and *provisional*, and MUST have its own navigation
entry distinct from the Standard browser. Below 768px each row MUST become a card.

#### Scenario: Filtering by provisional
- **WHEN** a member filters to provisional
- **THEN** only provisional definitions are listed

#### Scenario: Two definitions of one section
- **WHEN** a section has two adopted definitions
- **THEN** both are listed, each with its own name, version and references

#### Scenario: Needs my attention
- **WHEN** a member is eligible in an open round on a definition and has not answered
- **THEN** that definition appears under needs my attention for them and not for a member who has answered

#### Scenario: Local definitions are listed
- **WHEN** the community has local definitions
- **THEN** they appear in the index, labelled local

#### Scenario: Separate from the Standard browser
- **WHEN** a member is on the definitions index
- **THEN** only the Definitions navigation entry is marked current

#### Scenario: Another community
- **WHEN** another community's definitions exist
- **THEN** none appear

#### Scenario: A restricted definition
- **WHEN** a definition is restricted to stewards under a transparency exception
- **THEN** a member's index does not list it, and a steward's does

## ADDED Requirements

### Requirement: Definitions of one section are told apart by name

The first definition of a section SHALL be shown by the section's title. Every
further one MUST have a name of its own, different from the section's title and
from every other name in that section, ignoring case. Wherever a definition is
named, its own name MUST be used when it has one.

#### Scenario: A named definition
- **WHEN** a section's second definition is named "Commercial use"
- **THEN** its page, the index, search and the artifact page call it "Commercial use"

#### Scenario: A name already used in the section
- **WHEN** a definition is created with the name "commercial use" in that section
- **THEN** it is refused

#### Scenario: The same name in another section
- **WHEN** a definition in a different section is named "Commercial use"
- **THEN** it is stored

### Requirement: The name of a restricted definition is restricted with its text

A definition's own name MUST NOT be shown to a reader who may not read the
definition. Where such a definition is listed as existing, it MUST be shown by its
section's title.

#### Scenario: A member reads the layer checks
- **WHEN** an adopted Layer 0 definition with its own name is restricted, and a member opens the Standard page
- **THEN** the accessibility check lists it by its section's title and not by its name

#### Scenario: A member reads the artifact page
- **WHEN** one of a section's two definitions is restricted and a member opens the artifact
- **THEN** the section shows one definition by name, and a restricted one with no name and no link
