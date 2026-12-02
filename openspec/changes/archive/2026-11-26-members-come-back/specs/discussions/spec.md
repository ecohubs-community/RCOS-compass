## MODIFIED Requirements

### Requirement: A post can mention a member

A member MUST be able to mention another current member of the community in a
post, by writing their name after `@`. A name carried by exactly one current
member MUST be stored as that member's number, so the mention survives a rename,
a shared name and an erasure; a name carried by more than one MUST be kept as the
text written. A first name — the first word of a member's label — carried by
exactly one current member and equal to no member's full label MUST resolve the
same way. A typed number MUST still mention its member. With JavaScript the
composer MUST offer current members by their label and insert the name of the one
chosen. An edit box MUST show a stored mention as the name again. A mention MUST
be shown as the member's person label, so an erased member reads as a former
member.
A number that does not belong to a current member of this community MUST be shown
as the plain text written and MUST NOT resolve to anyone.
When a saved post keeps an `@name` that two or more current members' first names
match, the author MUST be told that it mentioned nobody and why. Any other
`@word` MUST be left as text without comment.

#### Scenario: Choosing a member while writing
- **WHEN** a member types `@` in the composer and chooses Lena Vogt
- **THEN** "@Lena Vogt" is inserted, the post is saved with her number, and it shows "@Lena Vogt"

#### Scenario: Without JavaScript
- **WHEN** a member without JavaScript writes `@Lena Vogt`, or `@M-0142` for a current member
- **THEN** the saved post shows that member's label as the mention

#### Scenario: A first name only one member carries
- **WHEN** a member writes `@Lena` and Lena Vogt is the only current member whose first name is Lena
- **THEN** the post is saved with her number, and she is notified of the mention

#### Scenario: A first name two members carry
- **WHEN** a member writes `@Ana` and Ana Restrepo and Ana Silva are both current members
- **THEN** it is saved as written, mentions nobody, and the author is told that two members are called Ana

#### Scenario: An at-sign that is not a name
- **WHEN** a member writes "@home" and no member is called Home
- **THEN** it is saved as written and the author is told nothing

#### Scenario: A shared name
- **WHEN** a post mentions a name two current members carry
- **THEN** it is saved as written and mentions nobody

#### Scenario: An erased member
- **WHEN** a mentioned member is later erased
- **THEN** the post shows the mention as "Former member (M-0142)"

#### Scenario: A number from another community
- **WHEN** a post mentions a number belonging only to a member of another community
- **THEN** the post shows the text as written, and no member of either community is named

#### Scenario: Mention text is not markup
- **WHEN** a mention is followed by text containing HTML
- **THEN** the HTML renders as words, as for any post
