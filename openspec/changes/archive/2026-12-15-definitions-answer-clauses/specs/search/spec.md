## ADDED Requirements

### Requirement: A cited clause names the definitions that answer it

A clause returned by the reverse lookup MUST name the adopted definitions recorded
as answering that clause which the reader may read, and MUST say it is unanswered
when no adopted definition answers it, even if its section has one. When only
definitions the reader may not read answer it, it MUST say it is answered without
naming them. A clause that asks for no answer MUST NOT be called unanswered.

#### Scenario: Two definitions answer the clause
- **WHEN** a search returns §2.2.4 and two adopted definitions answer it
- **THEN** both are linked by name

#### Scenario: Answered by a rule the reader may not read
- **WHEN** a member's search returns a clause that only a restricted definition answers
- **THEN** it is shown as answered, and the definition is not named

#### Scenario: Another clause of the section is answered
- **WHEN** a search returns §2.2.5 and the section's only adopted definition answers §2.2.3
- **THEN** §2.2.5 is shown as not answered yet
