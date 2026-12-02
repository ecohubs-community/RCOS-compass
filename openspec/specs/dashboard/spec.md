# dashboard Specification

## Purpose
What a member sees first when they open their community: what is waiting on them, how a new community gets started, and a welcome for someone who has not taken part yet. Everything shown is computed from the records when the page is read, and nothing is stored.
## Requirements
### Requirement: The dashboard shows what is waiting on the member

The dashboard MUST list, for the member reading it, each open discussion whose
current proposal version is not frozen and to which they may still respond and
have not: a version whose round is open and lists them as eligible without a
response, or a version with no round yet. For a member who may freeze, it MUST
also list each open discussion whose current version is not frozen, whose round
is closed or has a response from every eligible member, and which has no
unresolved objection. For a member who may invite, it MUST show the number of
pending join requests. The lists MUST be computed from the records at read time
and MUST NOT be stored. They MUST include nothing from another community.

#### Scenario: A proposal the member has not answered
- **WHEN** Ana posts a proposal and Lena has not responded
- **THEN** Lena's dashboard lists that discussion under "Waiting on you"

#### Scenario: A proposal before anyone responds
- **WHEN** a proposal version has no round yet
- **THEN** every current member sees it as waiting on them

#### Scenario: After responding
- **WHEN** Lena responds to the proposal
- **THEN** it no longer appears as waiting on her

#### Scenario: A member not eligible for the open round
- **WHEN** a member joined after the round on the current version opened
- **THEN** it is not listed as waiting on them

#### Scenario: Ready to record, for a steward
- **WHEN** every eligible member has responded and no objection is unresolved
- **THEN** a steward's dashboard lists the discussion as ready to record
- **AND** a member's dashboard does not

#### Scenario: An unresolved objection
- **WHEN** every eligible member has responded and one objection is neither withdrawn nor addressed
- **THEN** the discussion is not listed as ready to record

#### Scenario: Join requests
- **WHEN** two people have asked to join
- **THEN** a steward's dashboard says two join requests are waiting, and a member's says nothing about them

#### Scenario: Another community
- **WHEN** a member belongs to two communities
- **THEN** each dashboard lists only that community's discussions

### Requirement: A steward is shown how to get started until the community has begun

The dashboard MUST show a member who may manage settings three steps — describe
the community, invite someone, start a discussion — each marked done from the
records: a saved risk profile, another current member or a pending invitation,
and an existing discussion. The block MUST disappear when all three are done or
when the community has recorded a decision, and MUST NOT store any state of its
own. A member without that permission MUST NOT see it.

#### Scenario: Day one
- **WHEN** a steward opens the dashboard of a community with no profile, no other member and no discussion
- **THEN** all three steps are shown as not done, each linking to where it is done

#### Scenario: A step done elsewhere
- **WHEN** the steward saves the risk profile in Settings
- **THEN** that step shows as done on the dashboard

#### Scenario: The first decision
- **WHEN** the community records its first decision with the interview still unanswered
- **THEN** the block is no longer shown

#### Scenario: A member
- **WHEN** a member opens the dashboard on day one
- **THEN** no getting-started block is shown

### Requirement: A new member is welcomed until they take part

The dashboard MUST show a member who may not manage settings, and who has
written no post and given no response in this community, a short welcome from
the message registry saying what is asked of them, with links to what is
waiting on them and to the Path. It MUST NOT be shown once they have posted or
responded, and MUST NOT store any state of its own.

#### Scenario: A member who just joined
- **WHEN** Bruno accepts his invitation and opens the dashboard
- **THEN** the welcome is shown

#### Scenario: After the first response
- **WHEN** Bruno responds to a proposal
- **THEN** the welcome is no longer shown

