# search Specification

## Purpose
Covers full-text search: the `SearchIndex` interface that keeps the engine's query language out of the rest of the application, the community boundary carried on every indexed row and applied inside the query rather than to its results, why clause text is matched against the loaded standard instead of being copied per community, the transactional indexing that makes what exists findable at once, and the reverse lookup that cites the clauses and decisions governing a question without answering it.
## Requirements
### Requirement: Nothing outside the search module knows how search works

Full-text search MUST sit behind a `SearchIndex` interface, and the engine's
query language MUST NOT appear anywhere else in the application.

#### Scenario: A caller searches
- **WHEN** any service searches
- **THEN** it calls the interface and receives hits, without naming an engine

#### Scenario: Raw engine SQL appears elsewhere
- **WHEN** a file outside the search module writes full-text query syntax
- **THEN** the build fails

### Requirement: A search never crosses a community boundary

Every indexed row MUST carry its community, and the filter MUST be part of the
query rather than applied to its results.

What is indexed is what a community wrote: adopted definitions, decisions,
discussion titles, and document passages. Clause text MUST NOT be indexed per
community — it is identical for every one of them, and putting non-tenant data
inside a structure whose whole discipline is tenant isolation invites the leak it
exists to prevent. Clauses are matched against the loaded standard instead.

Every indexed row MUST also carry its visibility, and every query MUST filter on
it in the same way. A search MUST NOT be a route by which a reader reaches text
they could not read directly.

#### Scenario: Two communities use the same words
- **WHEN** two communities each have a decision about water
- **THEN** a member of one searching for water sees only their own

#### Scenario: A community that has written nothing
- **WHEN** a member of a community with no decisions or definitions searches
- **THEN** nothing of any community's is returned

#### Scenario: The standard is searched by every community
- **WHEN** two communities search for a word that appears only in the standard
- **THEN** both find the same clause
- **AND** the index holds no copy of the standard for either of them

#### Scenario: A restricted definition is searched for
- **WHEN** a member who may not see a restricted definition searches for words that appear only in it
- **THEN** nothing is returned

#### Scenario: Visibility changes
- **WHEN** a definition's visibility changes
- **THEN** the index reflects it in the same transaction, as it does for the text

### Requirement: What is findable matches what exists

Indexing MUST happen in the same transaction as the act that causes it, so a
decision, definition or discussion is findable as soon as it exists. Rebuilding
the index from the rows MUST produce the same result as building it incrementally.

#### Scenario: A decision is recorded
- **WHEN** a freeze completes
- **THEN** the decision is findable immediately

#### Scenario: A definition is superseded
- **WHEN** a new version is adopted
- **THEN** searching finds the current text, not the replaced text

#### Scenario: A document is deleted
- **WHEN** a document and its passages are removed
- **THEN** they are no longer findable

#### Scenario: The index is rebuilt
- **WHEN** the index is rebuilt from the rows
- **THEN** the same searches return the same hits as before the rebuild

### Requirement: The reverse lookup cites and does not answer

A plain-language question MUST return the clauses and decisions that govern it,
each with its reference. It MUST NOT return prose of its own, a summary, or an
answer to the governance question asked.

#### Scenario: A member asks about spending
- **WHEN** a member searches "can we spend €800 on the water pump?"
- **THEN** they get the clauses and decisions that govern spending, with references
- **AND** no sentence purporting to answer whether they can

#### Scenario: Nothing matches
- **WHEN** a question matches nothing
- **THEN** the member is told which words were searched for
- **AND** it does not appear that the feature failed

#### Scenario: No AI is configured
- **WHEN** the instance runs with no AI provider
- **THEN** the reverse lookup works exactly as it does with one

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

