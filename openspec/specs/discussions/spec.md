# discussions Specification

## Purpose
Covers where a community argues before it decides: a discussion belongs to one community and to at most one subject, a proposal is a first-class object rather than a post that looks different, deciding in a room reaches the same freeze as deciding in a thread, and any member may propose while only a steward may record.
## Requirements
### Requirement: A discussion belongs to one community, and to at most one subject

A discussion MUST be reachable only from inside the community that owns it. It
MAY name the clause or definition it is about, and MAY name neither — the field
is offered as optional and has to mean it. A clause it names MUST exist in the
standard the community adopted, and MUST be stored by the clause's stable key
whichever of the clause's two names was typed. A discussion started from a Path
item MUST also name that item's section, which MUST be an authored section of
the standard the community adopted; the section it names, or else the owner of
the clause it names, is the section a freeze of it adopts a definition for. When
the clause a member submits is owned by a different section than the one the
discussion was started from, the section MUST NOT be stored and the clause
decides.

#### Scenario: A member opens a discussion on a clause with no definition
- **WHEN** a member starts a discussion from a clause
- **THEN** the discussion is created against that clause
- **AND** it appears in that community's discussion list

#### Scenario: A member types the reference rather than the key
- **WHEN** a member enters the clause reference the standard browser shows them
- **THEN** the discussion is stored against that clause's stable key
- **AND** the community's outstanding work shows the discussion as already open

#### Scenario: A member leaves the clause field empty
- **WHEN** a member starts a discussion without naming a clause
- **THEN** the discussion is created about nothing in the standard
- **AND** it can be discussed and proposed on like any other

#### Scenario: A member names a clause the standard does not have
- **WHEN** a member enters a clause that is in neither name
- **THEN** the discussion is refused at that point, where the typing happened

#### Scenario: A member starts from a Path item whose section owns no clause
- **WHEN** a member starts a discussion from the Path item for "Non-Goals and Exclusions"
- **THEN** the discussion names that section and no clause
- **AND** it can be proposed on and frozen

#### Scenario: A member changes the prefilled clause to another section's
- **WHEN** a member starts from "Voluntary Exit" and replaces §3.6.1 with §3.6.5
- **THEN** the discussion names §3.6.5 and no section, and a freeze adopts for "Asset, Role, and Responsibility Separation"

#### Scenario: A section that is not authored, or not in the standard
- **WHEN** the start form names `purpose-charter.ratification-record` or a key the standard does not have
- **THEN** the discussion is refused at that point, and nothing is created

#### Scenario: A member of another community requests it
- **WHEN** a member of community B requests a discussion belonging to A
- **THEN** the answer is the same as for a discussion that does not exist

### Requirement: A proposal is a first-class object, not a post that looks different

A proposal MUST be a distinct record carrying its own text, version number and
author, MUST be attached to a discussion, and MUST be the only thing a freeze can
be based on.

#### Scenario: A proposal is written
- **WHEN** a member posts a proposal in a thread
- **THEN** it is recorded as a proposal with version 1

#### Scenario: A proposal is revised
- **WHEN** another proposal is posted in the same thread
- **THEN** it is version 2, and version 1 remains readable

#### Scenario: A freeze is attempted without a proposal
- **WHEN** a steward tries to freeze a discussion that has none
- **THEN** it is refused, and the reason names the missing proposal

### Requirement: Deciding in a room is a first-class path

A discussion MUST be able to be marked as decided offline, carrying a summary and
the proposal that came out of the meeting, and MUST then reach the same freeze
with the same required fields as any other path.

A meeting's summary MUST be recordable without a proposal. A summary with no
proposal MUST NOT mark the discussion decided offline.

#### Scenario: A thread is taken offline and returns
- **WHEN** a member marks a discussion decided offline and enters a summary and a proposal
- **THEN** the thread records who wrote the summary and when
- **AND** the discussion can be frozen

#### Scenario: A meeting produces no proposal
- **WHEN** a member writes up a meeting and leaves the proposal empty
- **THEN** the summary is recorded in the thread and no proposal version is written
- **AND** the discussion stays open rather than being marked decided offline

#### Scenario: The record says how it was reached
- **WHEN** a decision is frozen from an offline path
- **THEN** the decision records that the discussion happened offline

### Requirement: A member may propose; recording remains with a steward

Any member MUST be able to start a discussion, comment, and post a proposal. Only
a steward MUST be able to freeze.

#### Scenario: A member posts a proposal
- **WHEN** a plain member posts a proposal
- **THEN** it is accepted

#### Scenario: A member attempts a freeze
- **WHEN** a plain member submits the freeze form
- **THEN** it is refused, and no decision is created

### Requirement: A thread names who wrote each post

Every post in a discussion MUST be shown with its author, and the author MUST be
named through the one function that decides how a person is named, so that a
person who has asked to be forgotten is not named by this surface after their
erasure.

#### Scenario: A message is read
- **WHEN** a member reads a thread
- **THEN** each post shows who wrote it and when

#### Scenario: The author has been erased
- **WHEN** a post's author has been erased
- **THEN** the post still appears and is attributed to their community's former-member label
- **AND** their name appears nowhere on the screen

#### Scenario: A member has chosen a display name
- **WHEN** a post's author has set a display name in this community
- **THEN** the thread shows the display name rather than their account name

#### Scenario: A post from another community's thread
- **WHEN** a thread belonging to another community is requested
- **THEN** the answer is the same as for a thread that does not exist, and no author is disclosed

### Requirement: A revision says what changed

A proposal version after the first MUST be able to carry a note describing what
changed, and the note MUST be shown in the thread as an event at the point the
revision was made, alongside a way to compare that version with the one before
it.

The note MUST be optional: a revision without one is still a revision.

#### Scenario: A revision is posted with a note
- **WHEN** a member revises the proposal and describes what changed
- **THEN** the thread shows a revision event carrying the note and the new version number
- **AND** the event offers a comparison between the two versions

#### Scenario: A revision is posted without a note
- **WHEN** a member revises the proposal and writes no note
- **THEN** the thread still shows the revision event with the new version number

#### Scenario: The first version
- **WHEN** v1 is posted
- **THEN** no revision event is shown, because there is nothing it changed

### Requirement: A thread stays open after a freeze

Freezing a proposal MUST NOT end the discussion it came from. A thread that has
produced a decision MUST still accept messages, responses and new proposal
versions, so that a community can keep working on the same question and freeze a
later version when it is ready.

A thread MUST record which decision it most recently produced, and MUST say on
screen what has been decided so far rather than telling a member to start a new
discussion.

#### Scenario: The thread continues after a decision
- **WHEN** v3 has been frozen and a member posts a reply
- **THEN** the reply is accepted

#### Scenario: A later version is written
- **WHEN** a member posts a new proposal in a thread that has already produced a decision
- **THEN** it is recorded as the next version and becomes the one on the table

#### Scenario: The thread names its decisions
- **WHEN** a member opens a thread that has produced two decisions
- **THEN** the screen names the decision in force and does not tell them to start a new discussion

#### Scenario: An abandoned thread
- **WHEN** a member posts to a thread that was abandoned
- **THEN** it is refused, because abandoning is what ends a thread

#### Scenario: A suspended community
- **WHEN** a member posts to a thread in a suspended community
- **THEN** it is refused, because a suspended community reads and exports only

### Requirement: One version is selected, and the whole proposal panel follows it

A discussion MUST let a reader select any proposal version the thread has
produced. The proposal text, the responses, the linter result and the freeze MUST
all show that version and no other.

The selection MUST be addressable, so that a link to a version opens on it and
the panel works without JavaScript. With no selection given, the version the
discussion is currently asking about MUST be selected — not the most recent,
which is the same version only while nobody has moved the question.

A freeze submitted without naming a version MUST adopt the version being asked
about, for the same reason: recording the newest text under a tally gathered on
an older one is the failure this requirement exists to prevent.

#### Scenario: A version is selected
- **WHEN** a reader selects v2 in a thread that has reached v4
- **THEN** the panel shows v2's text, v2's responses and v2's linter result
- **AND** v4's responses are not counted anywhere on the panel

#### Scenario: A version is linked
- **WHEN** someone opens a link naming v2
- **THEN** the panel opens with v2 selected

#### Scenario: No version is named
- **WHEN** a reader opens the discussion with no version named
- **THEN** the version the discussion is asking about is selected

#### Scenario: No version is named and the question has been moved
- **WHEN** a reader opens a discussion where v4 exists and v3 is the version being asked about
- **THEN** v3 is selected, so the panel and the response form agree

#### Scenario: A version that does not exist
- **WHEN** a link names a version the thread never produced
- **THEN** the version being asked about is selected, rather than an empty panel

#### Scenario: A version from another discussion
- **WHEN** a link names a proposal belonging to a different discussion
- **THEN** it is not shown, and the version this discussion is asking about is selected

#### Scenario: A freeze names no version
- **WHEN** a freeze is submitted for a thread where v4 exists and v3 is being asked about, naming no version
- **THEN** v3 is the version recorded

#### Scenario: A thread with no proposal
- **WHEN** a reader opens a discussion nobody has proposed in
- **THEN** no version is selected and the panel offers writing one

### Requirement: Revising is a distinct act from replying

The composer MUST offer replying and revising as separate acts. Replying MUST
never create or alter a proposal version, and revising MUST always produce a new
version rather than editing the version on the table.

A revision MUST start from the text of the current version rather than from an
empty field.

#### Scenario: A member replies
- **WHEN** a member sends a reply
- **THEN** a message is recorded and the version on the table is unchanged

#### Scenario: A member revises
- **WHEN** a member revises the proposal
- **THEN** they are given the current version's text to edit
- **AND** submitting records a new version, leaving the previous one readable

#### Scenario: A member without permission to propose
- **WHEN** a member who may comment but not propose opens the composer
- **THEN** revising is not offered, and submitting a revision is refused

### Requirement: A message or the reason given with a vote can be replied to in place

A member who may comment MUST be able to reply to a message or to the reason
somebody gave with their vote, and the reply MUST be shown under the post it
answers rather than as a separate post in the conversation. A reply to a reply
MUST be filed under the post that started the exchange. A proposal and a
meeting summary MUST NOT take replies. Replying MUST work without JavaScript.

#### Scenario: A message is replied to
- **WHEN** a member replies to a message
- **THEN** the reply is recorded as a message that names the message it answers
- **AND** the thread shows it under that message

#### Scenario: An objection is answered
- **WHEN** a member replies to the reason somebody gave with an objection
- **THEN** the reply is shown under that reason, with the answers to that version
- **AND** the open objection says how many replies it has

#### Scenario: A reply is replied to
- **WHEN** a member replies to a reply
- **THEN** it is filed under the post that started the exchange, one level deep

#### Scenario: A proposal is not a thing to reply to
- **WHEN** a reply names a proposal version
- **THEN** it is refused, because a version is answered by voting on it or revising it

#### Scenario: A reply names a post in another thread
- **WHEN** a reply names a post that is not in this discussion
- **THEN** it is refused as not found, and nothing is written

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

### Requirement: A member may edit or delete their own messages

The author of a message MUST be able to change its text and to delete it; nobody
else MUST be able to do either, a steward included. Only a message MAY be edited
or deleted — not a proposal version, a meeting summary, or the reason given with
a vote. An edited message MUST say that it was edited, and when. A deleted
message MUST keep its place in the thread, with its replies under it, and MUST
show every reader but its author that a message was deleted, without its text.
Its author MUST still see the text and MUST be able to restore it. A deleted
message MUST NOT be replied to, and MUST NOT be read by a thread summary.

#### Scenario: A message is edited
- **WHEN** a member changes a message they wrote
- **THEN** the thread shows the new text marked as edited, with when
- **AND** a member the edit newly mentions is told; one already mentioned is not told again

#### Scenario: Somebody else's message
- **WHEN** a member tries to edit or delete a message somebody else wrote
- **THEN** it is refused

#### Scenario: A message is deleted
- **WHEN** a member deletes a message they wrote that has replies
- **THEN** other members see "Message has been deleted." in its place, and the replies stay under it
- **AND** the author sees their text struck through, and can restore it

### Requirement: A discussion names the version it is currently asking about

A discussion MUST record which proposal version the community is currently being
asked about, and MUST NOT derive it from which version is newest. A discussion
with no proposal MUST name none.

Posting a new version MUST make that version the current one. Existing
discussions MUST be read as asking about their highest-numbered proposal, so
that naming the version changes no thread's meaning.

#### Scenario: The first proposal
- **WHEN** a member posts v1 in a thread that had none
- **THEN** the discussion names v1 as the version it is asking about

#### Scenario: A revision moves the question
- **WHEN** a member posts v4 while v3 is current
- **THEN** the discussion names v4, and v3 becomes a version the community has moved past

#### Scenario: A thread with no proposal
- **WHEN** a thread has only messages
- **THEN** it names no version, and there is nothing to respond to

### Requirement: A steward may move the question back to an earlier version

Moving the question to a version other than the newest MUST be available to a
steward and MUST NOT be available to a member, because it decides what the
community is being asked.

The target MUST be a proposal in that discussion. Moving MUST record a post in
the thread naming who moved it and which version it moved from and to, and MUST
carry their reason where one was given. A version the community has moved past
MUST stay readable.

Moving MUST NOT change any decision already recorded, and MUST NOT prevent a
later version from being frozen.

#### Scenario: A steward puts an earlier version back
- **WHEN** a steward makes v3 current while v4 is on the table
- **THEN** v3 is the version that takes responses
- **AND** the thread carries a post saying the steward moved the question from v4 to v3

#### Scenario: A member tries
- **WHEN** a member with no steward permission tries to move the question
- **THEN** it is refused, and the current version is unchanged

#### Scenario: Another community's version
- **WHEN** the target is a proposal in a discussion belonging to another community
- **THEN** it is refused as not found, and nothing is recorded

#### Scenario: Not a proposal
- **WHEN** the target is an ordinary message in the same thread
- **THEN** it is refused, and the current version is unchanged

#### Scenario: Already current
- **WHEN** a steward makes current the version that already is
- **THEN** nothing changes and no post is written

#### Scenario: A frozen version is put back
- **WHEN** a steward makes current a version that a decision already adopted
- **THEN** it becomes the version that takes responses
- **AND** the decision that adopted it is unchanged

#### Scenario: Moving forward again
- **WHEN** a steward makes v4 current after having moved the question to v3
- **THEN** v4 takes responses again, and the thread carries both moves

### Requirement: The rail says which version is being asked about

The version list MUST distinguish the version the community is currently being
asked about from versions that merely exist, and MUST NOT present the newest
version as the question when it is not.

A version that is neither current nor frozen MUST read as a draft. The control
that moves the question MUST appear only where moving it is possible, and only
for somebody who may.

#### Scenario: A later draft exists
- **WHEN** v4 exists and v3 is current
- **THEN** v3 is marked as the question and v4 reads as a draft
- **AND** the response form is on v3

#### Scenario: A member reads the same screen
- **WHEN** a member with no steward permission opens a thread where v3 is current and v4 exists
- **THEN** they see which version is the question
- **AND** they are offered no control to move it

#### Scenario: Nothing to move
- **WHEN** the current version is the only proposal in the thread
- **THEN** no control to move the question is offered

### Requirement: A discussion shows the RCOS text it answers

A discussion that answers a section MUST show, in its header, a reference to
every clause that section cites, owned first. Each reference MUST be a link to
that clause in the standard browser, and MUST, where scripts run, open a sheet
instead, showing the section's requirement: every clause it cites with its
reference, normativity and text in the community's locale; why it matters; what
to define; and what not to define here. "What not to define here" MUST list only
what the standard itself assigns elsewhere — the other authored sections of the
same template, and the owner of each clause this section only references — each
with its question and references. It MUST NOT show text the standard does not
contain. The definition page's requirement column MUST show the same content.

#### Scenario: Opening a reference in a discussion
- **WHEN** a member in the "Voluntary Exit" discussion activates §3.6.2
- **THEN** a sheet opens with §3.6.1, §3.6.2 and §3.6.4, their MUST markers and text, §3.6.2 marked as the one chosen
- **AND** "Why it matters" and "What to define here" come from the standard's Voluntary Exit section
- **AND** "What NOT to define here" lists Forced Exit, Suspension, and Asset, Role, and Responsibility Separation with their references

#### Scenario: On a phone
- **WHEN** a member at 375 pixels wide activates a reference
- **THEN** the requirement opens as a full-width sheet from the bottom, every control at least 44 pixels, and closes with its close control or Escape, returning focus to the reference

#### Scenario: Without scripts
- **WHEN** a member with scripts disabled activates a reference
- **THEN** the standard browser opens at that clause

#### Scenario: A discussion about nothing in the standard
- **WHEN** a member opens a discussion that names no clause, section or definition
- **THEN** the header shows no reference and no sheet is offered

#### Scenario: The same requirement on the definition page
- **WHEN** a member opens the definition for "Voluntary Exit"
- **THEN** its requirement column shows the same clauses, why it matters, what to define and what not to define here as the discussion's sheet

### Requirement: A member may ask for the question to be moved back to an earlier version

A member or steward SHALL be able to ask, in the thread, for the question to be
moved back to an earlier proposal version, with a reason. The request MUST be
recorded as a thread post and as a record with a state of `open`, `granted`,
`declined`, `withdrawn` or `lapsed`. A member MUST have at most one open request
per discussion. Asking for the version that is already current MUST be refused.
Asking MUST NOT move the question.

#### Scenario: A member asks
- **WHEN** a member asks to put v3 back while v4 is current, with a reason
- **THEN** a post in the thread says they asked for v3 and why
- **AND** the request is open and v4 is still the question

#### Scenario: Asking for the current version
- **WHEN** a member asks for the version that is already current
- **THEN** it is refused

#### Scenario: Asking twice
- **WHEN** a member with an open request asks again in the same discussion
- **THEN** it is refused, naming their open request

#### Scenario: The requester withdraws
- **WHEN** the member withdraws their open request
- **THEN** it is withdrawn and the post says so

#### Scenario: Another community
- **WHEN** a member submits a request for a discussion in another community
- **THEN** the response is not found

### Requirement: A steward answers a move request from the thread

A steward SHALL be able to grant an open move request, which MUST move the
question to the requested version exactly as putting it back directly does, in
the same transaction as marking the request granted; or decline it with a
required note. Both MUST be attributed. A member MUST NOT be permitted to grant
or decline.

#### Scenario: A steward grants
- **WHEN** a steward grants a request for v3
- **THEN** v3 becomes the question, its superseded round reopens as putting it back does
- **AND** the request reads granted by that steward

#### Scenario: A steward declines
- **WHEN** a steward declines with the note "v4 fixes the notice period; let's finish it"
- **THEN** the request reads declined with the note, and the question does not move

#### Scenario: Declining without a note
- **WHEN** a steward declines without a note
- **THEN** it is refused and the request stays open

#### Scenario: A member tries to grant
- **WHEN** a member submits a grant directly
- **THEN** it is refused and the question does not move

### Requirement: A move request is settled when the question moves anyway

When the question moves while a request is open, the request SHALL be settled in
the same transaction: marked granted, attributed to whoever moved it, if the
question moved to the requested version; otherwise marked lapsed.

#### Scenario: A steward moves the question directly to the requested version
- **WHEN** a steward puts v3 back without answering the open request for v3
- **THEN** the request reads granted, attributed to that steward

#### Scenario: A newer version is posted
- **WHEN** v5 is posted while a request for v3 is open
- **THEN** the request reads lapsed

### Requirement: A discussion may be opened on a definition

A discussion SHALL be openable on an existing definition, in addition to a clause
or an open question. The definition MUST belong to the community. A discussion
opened on a definition MUST be linked to it.

#### Scenario: Opened on a local definition
- **WHEN** a member opens a discussion on a local definition
- **THEN** the discussion is linked to that definition and listed on its page

#### Scenario: A definition from another community
- **WHEN** the open form names a definition from another community
- **THEN** it is refused as not found and no discussion is created

### Requirement: The proposal panel is grouped into ordered steps

Once a discussion has a proposal, its panel MUST present the selected version
as numbered steps, in this order: **Read** (the text and its comparison),
**Respond** (the tally, the deadline, the answer form and the open and resolved
objections), **To pass** (only while the round on the version being asked about
is open), **Check** (the linter result) and **Record** (the freeze control,
only for someone who may freeze an open version). Each step MUST have a
heading and a one-line statement of what it is for. Steps MUST be numbered
consecutively from the steps that render, so no number is skipped. The
linter's per-line findings MUST sit inside a disclosure that opens without
JavaScript, while the linter's heading and summary stay visible. The panel MUST
not scroll sideways at 375px.

#### Scenario: A member reads the panel
- **WHEN** a member opens a discussion whose current version has an open round
- **THEN** the panel shows the steps Read, Respond, To pass and Check, numbered 1 to 4, in that order, and no Record step

#### Scenario: A steward reads the panel
- **WHEN** a steward opens the same discussion
- **THEN** the steps are numbered 1 to 5 and the fifth is Record

#### Scenario: No open round
- **WHEN** the version shown has no open round
- **THEN** there is no To pass step and Check is numbered 3

#### Scenario: Objections sit with the responses
- **WHEN** a version has an open objection
- **THEN** the objection is shown inside the Respond step, after the answer form

#### Scenario: Linter findings are one tap away
- **WHEN** a version's linter result has findings
- **THEN** the linter heading and its summary are visible, the findings are collapsed, and opening the disclosure shows them

#### Scenario: On a phone
- **WHEN** the panel is shown at 375px wide
- **THEN** every step is readable and the page does not scroll sideways

### Requirement: A discussion stays with the definition it adopted

When a freeze adopts a definition, the discussion MUST be linked to it, so that a
later freeze of the same discussion adopts that definition's next version. A
discussion that produced a decision before this requirement existed MUST be linked
to the definition that decision adopted.

#### Scenario: A thread decides twice
- **WHEN** a discussion on §2.2.4 added "Commercial use", and a later proposal in it is frozen
- **THEN** "Commercial use" gains version 2, and no further definition is created

#### Scenario: A thread from before
- **WHEN** an instance is updated, and a discussion on a clause had already been frozen
- **THEN** the next freeze of that discussion is a new version of the definition it adopted

#### Scenario: A freeze that fails
- **WHEN** a freeze is refused
- **THEN** the discussion is linked to nothing new

