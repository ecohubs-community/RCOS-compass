## ADDED Requirements

### Requirement: Reader questions are shown beside the clauses they explain

Where a section's clauses are quoted, the application MUST show the reader
questions RCOS publishes for any of them, each with its clause reference and its
answer, in the community's language. The questions MUST start collapsed and open
with one activation, by keyboard and by touch, and MUST work without JavaScript.
They MUST be presented as RCOS's explanations, neither part of the clause nor
recommendations. When no quoted clause has a question, no control MUST be shown.

#### Scenario: Member Obligations
- **WHEN** a member opens "Questions about these clauses" for "Member Obligations"
- **THEN** "Can we ask members to "help wherever needed"?" is shown with §3.4.5 and its answer

#### Scenario: A clause the section only cites
- **WHEN** a section cites a clause another section owns, and that clause has a question
- **THEN** the question is shown there too

#### Scenario: A German community
- **WHEN** a member of a German community opens the questions
- **THEN** question, answer and examples are in German

#### Scenario: No questions
- **WHEN** none of a section's clauses has a question
- **THEN** no "Questions about these clauses" control is shown

### Requirement: Good and bad examples are told apart in words

The application MUST show a reader question's examples that meet the rule and its
examples that do not in two lists under the question, each with a text heading
saying which it is. Colour or an icon MUST NOT be the only difference. A question
without examples MUST show no empty list.

#### Scenario: The limits of an obligation
- **WHEN** a member reads the question on §3.4.5
- **THEN** three examples are listed as meeting the rule
- **AND** three as not meeting it, each with its reason

#### Scenario: A question without examples
- **WHEN** a question has neither `good` nor `bad`
- **THEN** only the question, its reference and its answer are shown
