## Why

A click-through of 0.16.0 as a steward and two members (2026-11-25) found that
once the pilot blockers were out of the way (#18), the next thing that would
lose a real community in its first week is that **members are not pulled back
in**:

- **A new proposal reaches almost nobody.** `proposal.posted` goes to the
  people who have already written in that thread. Everyone else hears nothing
  until somebody responds, which opens the round and sends `consent.opened`.
  In a new thread that is nobody, so a proposal can sit unseen.
- **The dashboard doesn't say what is waiting for you.** It shows the Path's
  next five questions, attention counts and recent decisions. It doesn't show
  a proposal you haven't answered, or, for a steward, a proposal that is ready
  to record or a join request.
- **No first-run guidance.** A steward on day one has a dashboard of questions
  and no hint to tell Compass about the community (the five-question interview
  sits in Settings), invite people, or start a discussion. A new member gets no
  word on what is asked of them.
- **`@Lena` mentions nobody, silently.** Only a full label resolves, so a
  member who types the first name, which is what people type, thinks Lena was
  told when she wasn't.

The same pass found smaller things that make the numbers look wrong:

- The Path's reason says "it answers 2 clauses" next to a list of 3 owned refs.
  The count is required clauses only; the list is every owned clause.
- The Artifacts page says "3 of 22 complete" while the sidebar says "3 of 21".
  The page counts every artifact; the sidebar counts mandatory ones.
- The Artifacts intro says "Nothing here is a percentage of compliance", right
  above per-artifact percentages. The sentence is true, but it reads as false.
- The freeze form preselects *operational* for every decision, including the
  community's Primary Purpose, which RCOS §8.1.4 classes as constitutional. The
  type labels are also untranslated.
- An artifact page lists which definition answers each section, but never
  shows the adopted text, so a member can't read what the community decided.
- The landing page promises a per-artifact PDF/Markdown export. Export is one
  bundle of the whole community, in Settings.

Reasoning: the click-through notes in this change's `design.md` section
"Evidence"; `docs/03-data-model.md` §5 (derived status), §10 (attendance);
`openspec/specs/consent` (the round opens on the first response).

## What Changes

**Members come back**

- **A proposal version tells every current member**, except its author and
  anyone it mentions (they get the mention). They hear in the app and by
  immediate email, the same as `consent.opened` today: one email per proposal
  version.
- **A round opened by a first response no longer notifies.** Everyone who could
  be asked was told when the version was posted. Without this change, every
  member would get two emails per version. A round a steward opens deliberately
  with a deadline still notifies its eligible members, because the deadline is
  news. Putting an earlier version back on the table is unchanged.
- **"Waiting on you" on the dashboard**, computed and never stored:
  - for everyone: each open discussion whose current proposal this member can
    still respond to and hasn't;
  - for someone who may freeze: each proposal ready to record, meaning its round
    is closed or every eligible member has answered, and no objection is
    unresolved;
  - for someone who may admit members: the number of pending join requests.
- **"Getting started"** for stewards. Three steps, each done when the data says
  so: describe the community (the risk profile is set), invite someone (another
  member or a pending invitation exists), start a discussion (one exists). The
  block disappears when all three are done, or once the community has recorded
  its first decision. No dismissal state is stored.
- **A welcome for a new member**: three sentences on what is asked of them, with
  links to "Waiting on you" and the Path. It shows until they first post or
  respond, and is computed rather than stored.
- **Mentions by first name.** A first name carried by exactly one current
  member, and not also another member's full label, resolves like a full name.
  A first name that several members share is still kept as text. The author is
  now told so after saving ("@Ana mentioned nobody: 2 members are called Ana.
  Choose one from the list."). Any other `@word` is left alone.

- **A server with no mail configured stops retrying.** A notification email
  refused because `SMTP_URL` is unset is recorded once for the status page and
  not retried, and the worker takes the next batch at once when the last one
  was full. Without both, the extra proposal emails filled the single worker
  (five jobs a second) and document extractions waited minutes behind them.

**Smaller fixes**

- The Path reason counts what it names: "it answers N **required** clauses of
  the standard".
- The Artifacts page counts required artifacts, the same way the sidebar does
  ("3 of 21 required artifacts complete"), and lists optional ones separately.
  Its intro says the bars measure sections answered, a measure of work and not
  of compliance.
- The freeze form preselects **constitutional** when the thread's section is in
  Layer 0, and operational otherwise, with a line citing RCOS §8.1.4. The
  steward can still choose another type. Type labels are translated.
- The artifact page shows **the adopted text** of each answered section,
  rendered for the member reading it (the same `renderArtifact` the public page
  and the export use).
- The landing page's export copy describes what exists: one download of
  everything adopted, as PDF, Markdown and JSON.

**Considered and left out**

- *Attendees limited to responders.* Already fixed in #18: the form lists every
  current member.
- *"Start discussion" needs one more click.* The pre-filled form is the
  confirmation. Opening a thread from a link would create a record on a GET.
- *Per-artifact PDF.* This needs a new download endpoint (`docs/01` §2 lists
  the allowed ones) and a PDF render per request. The landing copy is corrected
  instead. Per-artifact PDF becomes a "coming later" item.
- *The tall header on a phone.* At 375px the sidebar (158px) and the top bar
  (114px, wrapped) push content 272px down. That is the app shell on every
  page, so it gets its own change.
- *Mention names on the definition page and the public page.* Adopted text there
  still shows `@M-0042`. The artifact page names them now. The public page must
  not name members at all, so it needs a decision of its own.
- *Translating every Path reason.* All reasons are English strings built in
  `ordering.ts`. Moving them to the registry is a separate change.

## Capabilities

### New Capabilities

- `dashboard`: what a member sees first: "Waiting on you", "Getting started"
  for stewards, and the welcome for a new member.

### Modified Capabilities

- `notifications`: a proposal tells every current member and is emailed; a
  round opened by a first response does not notify.
- `discussions`: mentions resolve a unique first name, and the author is told
  when a name they typed mentioned nobody.
- `path-ordering`: the reason names required clauses.
- `artifact-detail`: the adopted text is shown; the list counts required
  artifacts.
- `decisions`: the freeze form preselects the decision type from the section's
  layer.

## Impact

- **Services:**
  - `discussions.ts`: `tellThread` recipients.
  - `voting/consent-round.ts`: `createRound` notifies only when opened
    deliberately.
  - New `services/dashboard.ts`: `waitingOn`, `gettingStarted`, `isNewMember`.
  - `ordering.ts`: reason wording.
  - `artifacts.ts`: `artifactDetail` carries rendered text.
- **Shared:** `mentions.ts`: first-name resolution and an `unresolvedMentions`
  helper.
- **Mail:** a new immediate kind, `proposal.posted`. Messages in en, de, es.
  `MailNotConfiguredError` in `mail/transport.ts`; the notification-mail job
  returns `unconfigured` instead of throwing it.
- **Routes:**
  - dashboard: load and markup;
  - discussion page: the comment/proposal actions return the mention notice,
    and the freeze form's type default;
  - Artifacts list and artifact page;
  - landing `Features.svelte` and the story copy.
- **No schema change, no migration, no new env var.** Version 0.17.1 → 0.18.0,
  because members and stewards get new capabilities.
