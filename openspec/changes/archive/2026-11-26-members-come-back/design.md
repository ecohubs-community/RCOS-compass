## Evidence

Click-through of 0.16.0 on 2026-11-25. Ana (steward) and Lena and Bruno
(members) were seeded through `/__test/seed`, with `AI_PROVIDER=null` and no
SMTP.

- Ana posted a proposal in a new thread. Lena's bell stayed empty until Bruno
  responded; only then did `consent.opened` reach her.
- Lena's dashboard showed the next five Path questions. Nothing on it
  mentioned the proposal.
- Ana wrote "@Lena can you check this?". It was saved as text, and Lena got
  nothing.
- The Purpose Charter's Primary Purpose was frozen as *operational*, because
  that is what the form preselects.
- The Artifacts page said "3 of 22", the sidebar "3 of 21".

## Decisions

### D1. A proposal version is an ask of every member

Today `tellThread` gives `proposal.posted` only to thread participants. The
reason in the code is "a notification everybody gets is a notification nobody
reads". But every member already gets one immediate email per version, as
`consent.opened`; it just arrives late, on the first response. So that rule
didn't prevent the noise. It only delayed it, and made it depend on someone
else acting first.

What changes:

- The notification moves to the posting. Recipients are every current member
  except the author and those mentioned in the post (who get
  `discussion.mention` and nothing else, as now). It is in-app and an immediate
  email, kind `proposal.posted`.
- The email carries no proposal text: subject, one sentence naming the
  community, a link, and the preferences link. This is the rule every immediate
  email follows.
- `createRound` notifies only when `openedBy` is set, meaning a steward opened
  it with a deadline. A round opened by a first response has `openedBy = null`.
- `moveQuestion` (moving the question back to an earlier version) keeps its own
  `consent.opened` to members who still owe a response. Nothing about that
  changes.

The total stays at one immediate email per member per version. It now arrives
when the version is posted.

A member who joins between the posting and the first response is eligible but
was not told. They see it under "Waiting on you". We don't add a notification
on joining: a newcomer handed every open proposal at once gets a wall, not a
prompt.

### D2. "Waiting on you" is a query, not a table

`dashboard.waitingOn(ctx)` reads open discussions, their current proposal (the
same `currentProposal` the thread uses), its round, and the member's response.
It returns three lists.

**`respond`.** Each open discussion whose current version:

- is not frozen;
- has a round that is open and has this member eligible without a response,
  **or** has no round yet (any current member may respond, and their response
  opens it).

A member's own proposal is included, because in consent the author also says
whether they consent.

**`record`.** Only with `decision.freeze`. Each open discussion whose current
version is not frozen, and whose round:

- is closed, or has every eligible member answered;
- has no objection that is neither withdrawn nor addressed.

These are the same "ready" facts the thread's rail shows. They are read through
the same helpers, so the two can't disagree.

**`joinRequests`.** Only with `member.invite`: the count from
`listJoinRequests`.

Everything is filtered on `ctx.community.id`. Nothing is stored. The status is
derived, as everywhere (`docs/03` §5).

### D3. "Getting started" ends by itself

Three facts, each read from existing data:

| Step | Done when |
|---|---|
| Describe the community | `getRiskProfile(ctx)` is not null |
| Invite someone | another current membership exists, or a pending invitation |
| Start a discussion | any discussion exists in the community |

The block shows to members holding `settings.manage` while a step is open and
no decision has been recorded yet. A community that chooses never to answer
the interview stops seeing the block after its first decision. A dismiss
button would need stored per-person state for a hint, and the first decision
is a better signal than a click.

### D4. The welcome is computed too

The welcome shows to a member who has written no post and given no response in
this community. It is three sentences from the registry, with links to "Waiting
on you" (an in-page anchor) and the Path. Stewards don't see it; they get
"Getting started".

### D5. Mentions: first names, and saying when a name didn't resolve

`namesToMentions` gains a second pass. Take the first word of every current
member's label. A first word carried by exactly one member, and equal to no
member's full label, resolves to that member. The full-label pass runs first
and longest-first, as now, so "@Ana Maria" still beats "@Ana".

`unresolvedMentions(text, members)` returns the `@Name` tokens in the saved text
that match the first word of two or more members. Those are the only ones the
author is told about. Any other `@word` (an email-ish handle, "@home") is
ordinary text, and flagging it would be noise. The thread's load computes this for
the reader's own posts, and each shows one line under it, visible only to its
author, until they edit the text. Computing it at read time rather than
returning it from the action means the notice survives the redirect after
posting, and needs no flash state.

`mentionsToNames` is unchanged. A stored number shows the full label.

### D6. The freeze type default comes from the layer

The page load already resolves the thread's section. Its artifact's layer
decides the default: layer 0 → `constitutional` (RCOS §8.1.4: changes to the
Layer 0 purpose, scope, invariants or identity are constitutional), anything
else, or a local definition → `operational`. A one-line note under the radios
cites §8.1.4 when the default is constitutional. The service is unchanged. The
type is what the steward submits.

### D7. Adopted text on the artifact page

`artifactDetail` adds `rendered: renderArtifact(db, asSignedIn(ctx), key)`.
This is the renderer the public page and the export use, with the reader's
audience, so a restricted definition shows only to those who may read it. The
page shows each answered section's adopted text under a "Read the adopted text"
heading, after the section list. The markdown goes through the existing safe
renderer, never `{@html}` of raw input.

### D8. A server with no mail configured is not retried

Without `SMTP_URL` the transport refuses every send, and the job queue retried
each refusal five times with backoff. That was harmless while a mail job was
rare. With a proposal emailing every member, a busy server without mail (the e2e
suite, a self-hoster who has not set it up yet) filled the one worker with
retries that cannot succeed, and document extractions waited behind them. The
refusal is now its own error class, `MailNotConfiguredError`. The mail job
records it for the status page, through the transport wrapper as before, and
ends instead of retrying. A mail server that is down is still retried.

The worker also stops sleeping between full batches. It took five jobs, then
waited a second, whatever was queued: a ceiling of five jobs a second that a
burst of proposal emails reached easily. A batch that comes back full now means
more is waiting, so the next is taken after one turn of the event loop. A
partial batch still waits the interval, so an idle server still polls once a
second.

## Risks

- **More immediate email per member than before.** Not more per version, but
  it arrives earlier, so it is felt sooner. A member can turn email off, as
  now.
- **Ambiguous first names.** "@Ana" with two Anas stays text, as before, but
  the author is now told. That is the fix.
