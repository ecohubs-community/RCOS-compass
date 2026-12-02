## MODIFIED Requirements

### Requirement: A member is told what happened where they can act on it

The application MUST record a notification for each recipient of an event that
concerns them — a proposal posted in their community, a reply in a discussion
they joined, a mention, a consent round opened with a deadline or closing, a
decision frozen, a review date reached, a discussion they opened gone quiet, a
change to their role, a withdrawn compliance claim for stewards — and MUST show
them in the application, in the bell and on the notifications page.

A proposal version MUST notify every current member of the community except its
author and the members it mentions, who are told of the mention instead. A
round opened by a member's first response MUST NOT notify anyone, because every
member who could be asked was told when the version was posted. A round a
steward opens deliberately MUST notify its eligible members.

#### Scenario: A proposal is posted
- **WHEN** a member posts a proposal in a discussion nobody else has joined
- **THEN** every other current member of the community has a notification

#### Scenario: A proposal mentions someone
- **WHEN** a proposal mentions Lena
- **THEN** Lena has the mention notification and no second notification for the same post

#### Scenario: The first response opens the round
- **WHEN** Bruno's response opens the round on a version
- **THEN** no member is notified that a round opened

#### Scenario: A steward opens a round with a deadline
- **WHEN** a steward opens a round on a version with a closing time
- **THEN** each eligible member except the steward is notified

#### Scenario: The author of the event
- **WHEN** a member performs the action themselves
- **THEN** they receive no notification for their own act

#### Scenario: Notifications are per community
- **WHEN** a member belongs to two communities
- **THEN** each notification names the community it came from, and none crosses between them

#### Scenario: Shown in the application
- **WHEN** a notification is written for a member
- **THEN** it appears in that member's bell and on their notifications page for that community

### Requirement: Events that need attention now are emailed after the act commits

The application MUST send email for a proposal posted, a consent round opening
or closing, a role change, a removal and a withdrawn compliance claim from a
background job after the act's transaction commits. It MUST carry a subject
line, a sentence naming the kind of event and the community, a link into the
application, and a link to email preferences — and MUST NOT carry discussion,
proposal, definition or decision text. It MUST NOT be sent to a member who has
turned email off. A send refused because no mail server is configured MUST be
recorded and MUST NOT be retried, since no retry can succeed before an operator
configures one.

#### Scenario: A role change
- **WHEN** a member's role is changed
- **THEN** an email is sent after the change commits, naming the community and linking to it, with no other content

#### Scenario: A proposal is posted
- **WHEN** Ana posts a proposal titled "Quiet hours"
- **THEN** each other member with email on is sent an email naming the community and linking to the discussion
- **AND** the email does not contain "Quiet hours" or any of the proposal's text

#### Scenario: Email off
- **WHEN** a member who turned email off becomes eligible for a closing consent round
- **THEN** they have the in-app reminder and no email

#### Scenario: The send fails
- **WHEN** the mail server refuses the message
- **THEN** the role change stands, and the failure is recorded for the status page

#### Scenario: No mail server is configured
- **WHEN** a notification email is due and the server has no `SMTP_URL`
- **THEN** the failure is recorded for the status page once, and the email is not retried

#### Scenario: Opening from an email
- **WHEN** a member follows the link in an email
- **THEN** they reach the subject, and the notification is not marked read by following it
