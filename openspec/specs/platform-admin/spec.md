# platform-admin Specification

## Purpose
Describes the operator-facing admin console: who may reach it, the boundary that keeps platform admins out of community content, how tenants are created by inviting an owner, and how destructive actions stay deliberate, reversible and audited.
## Requirements
### Requirement: The admin console is reachable only by a verified, listed, two-factor admin

Access MUST require a verified email listed in configuration and an enrolled
second factor, checked on every request.

#### Scenario: An ordinary member requests an admin route
- **WHEN** a signed-in member or steward requests any admin path
- **THEN** the response is 404

#### Scenario: An unauthenticated request
- **WHEN** a request with no session hits an admin path
- **THEN** the response is 404

#### Scenario: The configuration no longer lists the address
- **WHEN** an address is removed from the admin list and the process restarts
- **THEN** that user's next admin request is refused

### Requirement: Platform admins see tenant metadata, never community content

Admin services MUST NOT read definitions, discussions, documents, decisions, or
member personal data beyond the owner's contact address.

#### Scenario: The admin service boundary is inspected
- **WHEN** the admin services are checked for imports of content services or tables
- **THEN** none are found

#### Scenario: A tenant is viewed
- **WHEN** an admin opens a community's detail page
- **THEN** they see name, slug, status, member counts, usage and limits
- **AND** they see no governance content

### Requirement: Creating a tenant invites an owner without making the admin a member

Creating a community MUST invite an owner by email rather than granting the
acting admin any membership in it.

#### Scenario: A community is created
- **WHEN** an admin creates a community with an owner address
- **THEN** exactly one community, one pending steward invitation carrying the owner flag, and one default local artifact exist
- **AND** the admin holds no membership in it
- **AND** an audit event records the creation

#### Scenario: A reserved or duplicate slug
- **WHEN** the slug is already taken or is a reserved word
- **THEN** creation is refused with a message naming the problem

### Requirement: Destructive actions are deliberate, reversible and recorded

Suspension and deletion MUST require confirmation and a reason, MUST be audit
logged, and deletion MUST be recoverable for a grace period.

#### Scenario: A community is suspended
- **WHEN** an admin suspends a community with a reason
- **THEN** members may still read and export, writes are refused, and an audit event records the reason

#### Scenario: A community is deleted and restored
- **WHEN** an admin soft-deletes a community and then restores it within the grace period
- **THEN** the community and its data are intact

#### Scenario: Every admin action is recorded
- **WHEN** any admin action changes state
- **THEN** an audit event records the actor, address, IP, target and change

### Requirement: An operator can create the first admin accounts from the server

`pnpm admin:create` MUST create an account, with its address verified and no
password, for every address in `ADMIN_EMAILS` that has none, and MUST leave
every existing account unchanged. It MUST refuse to run without `DATABASE_URL`
or with an empty `ADMIN_EMAILS`. It is the only way an account is made without
an invitation or a join link, and it runs only from the server's shell: sign-up
stays closed to everyone else.

#### Scenario: A new instance
- **WHEN** an operator runs `pnpm admin:create` on a database nobody has opened, with two addresses in `ADMIN_EMAILS`
- **THEN** both have a verified account and can sign in with a sign-in link

#### Scenario: Run again
- **WHEN** it runs again after a third address is added
- **THEN** only the third is created, and the first two are untouched

#### Scenario: Nothing to do
- **WHEN** `ADMIN_EMAILS` is empty
- **THEN** it refuses and creates nothing

### Requirement: The sign-in page offers a sign-in link

The sign-in page MUST let a person ask for a sign-in link by email instead of
entering a password, so an account with no password can sign in. It MUST answer
an address with no account exactly as it answers one with an account. A link it
mailed that does not work MUST lead back to the sign-in page, which MUST say
that the link expired or was already used, keep where the person was going, and
never show the reason code it was given.

#### Scenario: A link that was used or expired
- **WHEN** a signed-out person follows a used or expired link asked for on the sign-in page
- **THEN** the sign-in page says so, and a new link asked for there leads where the first one would have

#### Scenario: An account with no password
- **WHEN** someone whose account has no password enters their address and asks for a link
- **THEN** a sign-in link is mailed to that address

#### Scenario: An unknown address
- **WHEN** someone asks for a link for an address with no account
- **THEN** the page shows the same confirmation, and following any link makes no account
