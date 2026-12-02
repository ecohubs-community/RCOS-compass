## 1. A proposal reaches every member

- [x] 1.1 `tellThread`: a proposal notifies every current member except author and mentioned (`mail: true`); replies unchanged
- [x] 1.2 `createRound`: notify only when opened deliberately (`openedBy` set)
- [x] 1.3 Mail: immediate kind `proposal.posted` in `notification-mail.ts` and `mail/messages.ts`; messages en, de, es; no proposal text
- [x] 1.4 Tests (integration): proposal in an empty thread notifies every other member; mentioned member gets only the mention; first response notifies nobody; deliberate open notifies eligible; email queued without the title; member of another community gets nothing
- [x] 1.5 `MailNotConfiguredError`; notification-mail records it and does not retry; the worker takes the next batch at once after a full one; tests

## 2. Dashboard

- [x] 2.1 `services/dashboard.ts`: `waitingOn(ctx)` (respond, record, joinRequests), `gettingStarted(ctx)`, `isNewMember(ctx)`; `requirePermission(ctx, 'community.read')`
- [x] 2.2 Dashboard load and markup: "Waiting on you" first, "Getting started" for stewards, welcome for new members; cards on a phone; copy in the registry (en, de, es)
- [x] 2.3 Tests (integration): every scenario in `specs/dashboard`; tenant isolation; a member never sees record or join items

## 3. Mentions

- [x] 3.1 `mentions.ts`: unique first names resolve; `unresolvedMentions` for shared first names
- [x] 3.2 The thread load computes the unresolved names for the reader's own posts; one line under each, until it is edited
- [x] 3.3 Tests (unit): first name, shared first name, full label beats first name, "@home" ignored, first name equal to another's full label stays text; (integration) `@Lena` notifies Lena

## 4. Smaller fixes

- [x] 4.1 `ordering.ts`: "it answers N required clauses of the standard"; test with a section owning a non-required clause
- [x] 4.2 Artifacts list moved into `listArtifacts` (service); required count equals the sidebar's, optional counted apart; intro copy (en, de, es); test
- [x] 4.3 Freeze form: type preselected from the layer, §8.1.4 note, translated labels; test the load's default for Layer 0 and Layer 3
- [x] 4.4 Artifact page: adopted text via `renderArtifact` for the reader's audience, mentions named as in the thread; tests for shown, nothing-yet and restricted
- [x] 4.5 Landing: export copy describes the one bundle; per-artifact PDF tagged "Coming later" if mentioned

## 5. Shipping

- [x] 5.1 `pnpm version minor --no-git-tag-version` (0.17.1 → 0.18.0)
- [x] 5.2 `pnpm check`, `pnpm test`, `pnpm lint` pass; e2e for dashboard and freeze specs touched
- [x] 5.3 Browser click-through as steward and member, desktop and 375px
