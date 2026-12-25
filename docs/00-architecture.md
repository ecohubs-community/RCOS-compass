---
status: draft for discussion
version: 0.1
date: 2026-08-31
relates_to: ../UI Spec — v0.1 (draft).md
---

# RCOS Compass — Architecture & Tech Stack

Scope: what we build with, how the pieces fit, and the constraints that keep the
post-MVP options (Postgres, Tauri, self-hosting, local AI) cheap.

---

## 1. Stack

Versions are the latest published as of 2026-08-31. Pin exact versions in
`package.json`; upgrade deliberately, never with `^` drift on the framework tier.

| Concern | Choice | Version | Why |
|---|---|---|---|
| Spec workflow | **OpenSpec** | CLI, global | Spec-driven development: every non-trivial change starts as a proposal under `openspec/changes/`. Matches a product whose whole thesis is "explicit beats implicit". |
| Framework | **SvelteKit** | 2.70.x | SSR by default, form actions, one deploy artifact. The app is member-authenticated and server-rendered — §1.6 of the UI spec depends on it. |
| Language | **Svelte 5 (runes)** | 5.57.x | `$state` / `$derived` / `$props`. No stores in component code except the few documented cross-cutting ones. |
| UI primitives | **Bits UI** | 2.19.x | Headless, accessible, Svelte 5 native. We own the styling; they own the ARIA and focus management. |
| Styling | **Tailwind CSS** | 4.3.x | CSS-first config (`@theme` in `app.css`), no `tailwind.config.js`. See `02-component-guidelines.md` for the no-custom-CSS rule and its narrow exceptions. |
| DB (MVP) | **SQLite** | via `better-sqlite3` | Single file, trivially self-hostable, ships in the Docker image. WAL mode. |
| DB (post-MVP) | **PostgreSQL** | 16+ | Only when a hosted multi-tenant deployment needs it. See §5 for the portability rules that make this a config change, not a rewrite. |
| ORM / migrations | **Drizzle ORM + drizzle-kit** | 0.45.x | Typed schema, SQL-shaped, generated migrations checked into git. |
| Auth | **better-auth** | 1.7.x | Email+password and magic-link, sessions in DB, organization-shaped multi-tenancy, invitations. |
| Validation | **Valibot** | 1.x | Every server boundary. Smaller than Zod, same ergonomics; one schema per action, exported for tests. |
| AI | **Provider interface + Google AI Studio adapter** (`@google/genai` 2.20.x) | | See §4. Never called from the browser. |
| Email | **Nodemailer over SMTP**, behind a transport interface a Resend adapter could slot into (not built) | 9.1.x | *Added in review — the spec promised invites and review-date nags with no way to send them.* |
| Testing | **Vitest** 4.1.x, **Playwright** 1.62.x | | See `06-testing-strategy.md`. |
| Lint/format | ESLint 9 flat config, Prettier, `svelte-check` | | |
| Runtime | Node 24 LTS, pnpm 10 | | |
| Packaging | The `adapter-node` build, run by Node on a Plesk server (§7); a Docker image (app + SQLite volume) as the secondary path | | The self-host promise in UI spec §2. |
| Desktop (post-MVP) | **Tauri 2** | | Wraps the same frontend against a remote server. Constrains nothing today except §2's "services, not routes" rule. |

**Deliberately not in the stack:** a component library with opinions (shadcn-svelte
is fine to copy patterns from, not to depend on), a state-management library,
tRPC/GraphQL (SvelteKit's own boundary is the API), a CSS-in-JS layer, Redis
(SQLite handles MVP rate-limit and job state), Prisma.

---

## 2. Shape of the codebase

```
openspec/                    proposals + capability specs (source of truth for behaviour)
docs/                        these documents
standard/                    RCOS as data — YAML, versioned (UI spec §8, docs/09)
  rcos-core/0.1/             clauses, sections, artifacts, glossary, meta, specSections (.yaml) and
                             schema.json — vendored byte for byte; sections carry the Path
                             question, prompts and examples per locale; specSections carries the
                             reader questions shown beside a clause
    annotations.yaml         Compass's own, outside the manifest: effort and dependency edges
  rcos-module-*/<version>/   same shape — post-MVP content, MVP-ready loader
  upstream-manifest.json     sha256 per vendored file; `pnpm check:standard` holds the copy to it
  migrations/                core-0.1-to-0.2.yaml … — NOT BUILT: comes with P8 (post-MVP)
  schema.json                NOT BUILT here: upstream publishes one per version (vendored, unused);
                             CI checks hashes and the one-owner invariant instead
src/
  lib/
    server/                  NEVER importable from a .svelte file
      db/schema/*.ts         drizzle tables, one file per bounded area
      db/index.ts            connection, migrations at boot
      services/*.ts          ALL business logic. Pure-ish, takes a ctx, returns data
      auth/                  better-auth config, guards, permission matrix
      ai/                    provider interface + adapters (§4)
      standard/              multi-standard, multi-version loader + cache
      audit.ts               append-only audit log writer
    components/
      ui/                    primitives — thin Bits UI wrappers (Button, Dialog, …)
      rcos/                  domain components (StatusChip, ClauseRef, ReadinessBar, …)
    shared/                  types + valibot schemas usable on both sides
  routes/
    (public)/                anonymous: marketing, /c/[slug]/public/*
    (app)/c/[slug]/          tenant-scoped, member-authenticated
    (admin)/admin/           platform admin (05-admin-console.md)
    api/                     only the endpoints §2 of 01-server-client-contract allows
  hooks.server.ts            session, tenant resolution, rate limit, security headers
tests/
  unit/ integration/ e2e/ fixtures/
```

**The one structural rule:** route files (`+page.server.ts`, `+server.ts`) contain
*no* business logic. They parse input, call a service in `src/lib/server/services`,
and shape the response. Everything a route can do, a script, a test, a future
Tauri client, or a background job can do by calling the same service. This is
what makes the post-MVP transports free.

---

## 3. Multi-tenancy

- **Tenant = community.** Every tenant-owned table carries `community_id`, not
  nullable, indexed first in every composite index.
- **The tenant comes from the URL** (`/c/[slug]/…`) and is resolved once in
  `hooks.server.ts` into `locals.community` + `locals.membership`. A request with
  no membership for that community 404s (not 403 — do not confirm existence).
- **Never accept a `communityId` from the client.** Services take the resolved
  community from a `ctx` object; a service that queries without a community
  filter is a bug that the tenant-isolation test suite is designed to catch.
- Users may belong to many communities with a different role in each.
- The community switcher changes the URL. There is no "active tenant" in the
  session — session-held tenancy is how cross-tenant leaks happen.
- **Two per-request values come from the tenant, one from the person.** The
  interface language is the community's (`locale.ts`); the time zone moments are
  shown in is the person's, falling back to the community's
  (`#lib/time/zone.ts#timeZoneFor`). Layouts hand both to the client so the
  server and the browser render the same text, and jobs and emails call the same
  resolver for their recipient.

---

## 4. AI provider abstraction

```ts
// src/lib/server/ai/provider.ts
export interface AiProvider {
  readonly id: string;                       // 'google' | 'openai-compatible' | 'null'
  complete(req: AiRequest): Promise<AiResult>;
  stream?(req: AiRequest): AsyncIterable<string>;
}
export interface AiRequest {
  task: AiTask;            // 'map-document' | 'lint-definition' | 'plain-language' | 'summarise-thread'
  system: string;
  input: string;           // ALWAYS treated as untrusted data (see 04-security.md §5)
  json?: object;           // response schema when structured output is required
  maxOutputTokens: number;
}
export interface AiResult { text: string; parsed?: unknown; usage: { in: number; out: number }; model: string; }
```

Rules:

1. **Server-only.** No API key ever reaches the browser. AI responses reach the
   client through a normal load/action or an SSE endpoint we own.
2. **Selected by env**, not by code: `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`,
   `AI_BASE_URL`. A community may override the provider in settings (UI spec
   §4.9); a self-hosted instance may point `AI_BASE_URL` at a local Ollama.
   Swapping Google AI Studio for Tinfoil or an OpenAI-compatible endpoint is a
   `.env` change plus one adapter file.
3. **`null` provider is a first-class option.** Every AI feature must degrade to
   a manual path (UI spec §6.1 already says this for document mapping). CI runs
   with `AI_PROVIDER=null`.
4. **AI is off by default on a new community.** Enabling it is an explicit act by
   an owner or steward, on a screen that names the provider and states its data
   terms. The reason is specific: governance drafts are among the most sensitive
   text a community holds, and some hosted model tiers reserve the right to train
   on submitted prompts. Use a tier with no-training terms, and say which one it
   is in the settings screen rather than in a policy nobody reads.
5. **Every call is logged** — task, tenant, actor, model, token counts, latency,
   and a hash of the input — to the `ai_call` table. Per-community monthly token
   budget with a hard stop and a visible usage figure in settings.
6. **Prompts live in `src/lib/server/ai/prompts/*.ts`** as exported constants, are
   versioned, and are covered by fixture tests. Never build a prompt inline in a
   service.
7. **No AI call may write state.** AI output becomes a *suggestion row* that a
   human confirms. This is a code-level invariant, not a UI convention.

---

## 5. Data-layer portability (SQLite now, Postgres later)

Follow these and the migration is a driver swap:

- **IDs are application-generated UUIDv7 strings**, never `AUTOINCREMENT`. Sortable,
  portable, safe to expose. (Exception: the per-tenant decision sequence — see `03-data-model.md` §6.)
- **Timestamps are integer epoch-milliseconds** (`integer({ mode: 'timestamp_ms' })`).
  No SQLite date functions, no locale-dependent text dates.
- **Booleans are integers** via Drizzle's `mode: 'boolean'`.
- **No raw SQL outside `src/lib/server/db`.** Where raw SQL is unavoidable
  (FTS5, recursive CTEs), it lives behind an interface with one file per engine.

  > **`no-restricted-syntax` does not accumulate across flat-config blocks.**
  > The last block matching a file replaces the rule's options entirely, so two
  > boundaries both spelled with that rule silently disable each other for every
  > file they share. P5 hit this adding the FTS5 boundary beside the
  > role-comparison one, and the probe passed with nothing enforced. Selectors
  > are named constants in `eslint.config.js` and composed per scope; a boundary
  > with a hole in it is worse than none, because it is trusted.
- **Full-text search is behind `SearchIndex`** — FTS5 today, `tsvector` later.
  Nothing else in the app knows how search is implemented. Built in P5:
  `src/lib/server/search/` holds the interface, the tokeniser and one engine
  file, and an ESLint rule refuses FTS5's query language anywhere else. The
  tenant is a column *inside* the virtual table and every statement filters on
  it — a search that fetches across communities and narrows the results
  afterwards is one refactor away from not narrowing them.
- **The index is written inside the transaction that changes a row**, not by a
  job. A decision that exists and is unfindable for thirty seconds is one a
  member concludes did not save. `pnpm search:rebuild` exists for the first
  deploy and for drift, and is idempotent; the release step is migrate,
  rebuild, serve.
- **JSON columns are allowed** for open-ended blobs (linter results, AI usage
  metadata) but never for anything we filter or join on.
- Money-like values (spending thresholds inside definitions) are text inside
  definition bodies, not typed columns. We do not do accounting (UI spec §9).

---

## 6. Background jobs, and the single-instance constraint

Four things must happen outside a request: document extraction, the git mirror
push, export bundle generation, and the nightly expiry/review sweeps. They need a
runtime, and the spec previously said "a job" without saying what runs it.

**A `job` table in the same SQLite database, worked by an in-process runner.**
Rows carry `kind`, `payload`, `run_after`, `attempts`, `locked_until`,
`last_error`. The worker claims with a visibility timeout, retries with
exponential backoff, and gives up after 5 attempts into a dead-letter state
visible on `/admin/status`. **Every job handler must be idempotent** — delivery is
at-least-once, and a git push or an export that runs twice must be harmless.

The honest consequence: **the MVP runs as a single instance.** SQLite plus an
in-process worker plus in-process rate limiting means one process, vertically
scaled. That is fine for the pilot and for self-hosting, and it is the reason the
portability rules in §5 exist — the day horizontal scaling matters, Postgres and
an external queue are the change, not a rewrite. Migrations run at boot, which is
only safe because there is one instance; when that stops being true, migrations
move to a release step.

## 7. Deployment target and URL shape

- **`adapter-node` on a server with a real disk**, not a serverless platform.
  Serverless would force libSQL/Turso or Postgres on day one and break the
  in-process worker — a real decision, made here so nobody discovers it during P2.

  > **Decided 2026-09-23.** The first deployment is a **Plesk server running
  > Node**: the build started with `node build/index.js`, one process, the data
  > directory (database + uploads) outside anything a redeploy replaces. The
  > Docker image stays supported and smoke-tested in CI, but is the secondary
  > path. Steps and the required environment are in the README, §Deployment.
- **Path-based tenancy** — `app.example.org/c/valle-verde/…`. One origin, one
  cookie, no wildcard TLS, no subdomain-scoped session bugs.
- **Leave room for community sites on their own domains.** A community publishing
  its governance at `governance.theircommunity.org` is a real post-MVP ask
  (UI spec §7). Three things keep it cheap, and all three are free today:
  the `(public)` route group is already separate from the authenticated app;
  host-based tenant resolution is **additive** — `hooks.server.ts` resolves the
  community from the path *or*, if the request Host matches a verified custom
  domain, from that — and it must never become the *only* path; and every colour,
  font and spacing value is already a token, so theming is a token file rather
  than a refactor. Do not build any of it now. Do not close the door either.
- **Browser support:** current and previous versions of Chrome, Firefox, Safari
  and Edge. No polyfills for older engines. Accessibility target is **WCAG 2.1 AA**,
  stated so it can be tested rather than aspired to.

## 8. Document toolchain

Named here so the choice is deliberate and CSP-compatible:

- **PDF text extraction:** `unpdf` / `pdfjs-dist`, in a genuine
  `worker_threads` worker since `document-paragraphs`: the parsing half is a
  plain-JS file loaded as a string (`?raw`) and run with
  `new Worker(code, { eval: true })` — the one shape that works identically
  under vitest, the dev server and the adapter-node build without asking the
  bundler to emit a worker chunk. The worker is terminated at the extraction
  deadline and capped by `EXTRACT_MAX_HEAP_MB`; every heuristic that turns
  parser output into passages (paragraphs from line geometry, headings from
  font size, columns from the gutter) stays typed in `extract.ts`.
- **DOCX:** `mammoth` to HTML in the same worker, then walked to text +
  structure — the HTML is never stored or rendered.
- **Viewer (`document-original-view`):** `pdfjs-dist` **6.3.289**, pinned exactly
  and self-hosted, loaded only when a PDF's original view is opened
  (`src/lib/components/documents/pdf/`). Every page is drawn in the member's own
  tab: parsing in a Web Worker served from `/_app/`, standard fonts and CMaps
  copied under `/_app/immutable/pdfjs-<version>/` by `scripts/vite-pdfjs-assets.mjs`
  (pdf.js fetches them by name, so they bypass fingerprinting). Options, all in
  `load.ts`: XFA off, `useWasm: false` with no `wasmUrl` (JPEG 2000 and JBIG2
  images render blank rather than the policy gaining `wasm-unsafe-eval`),
  `maxImageSize` 16 MP, system fonts off; pages render with annotations disabled
  and the canvas held under 16 MP. pdf.js 6 compiles no font code, so the
  CVE-2024-4367 switch (`isEvalSupported`) no longer exists to set. Highlights
  map stored line boxes through the page viewport's transform. The text view
  stays the server-rendered fallback without JavaScript and when rendering fails.
- **PDF generation** (export bundle, printable register): render a self-contained
  print stylesheet to PDF with headless Chromium via Playwright.

  > **Corrected in P6.** "Already a dependency" meant a *dev* dependency, and
  > promoting it puts a few hundred megabytes of browser on every deployment for
  > a third format of a bundle that is complete without it. Adding it as an
  > optional dependency pulled a second `playwright-core` into the tree beside
  > the test runner's and broke type-checking. So it is not a dependency at all:
  > `export-pdf.ts` resolves it through a non-literal specifier, an instance that
  > wants printable copies installs it, and **the manifest records whether the
  > PDF is in the bundle** — one that silently varies in content is worse than
  > one that is honestly smaller. The HTML is generated rather than fetched from
  > a route, because rendering a page that needs a session would mean the export
  > job authenticating to its own server.
- **No OCR in MVP.** A PDF with no text layer is detected on upload and the
  member is told plainly: *"This looks like a scan — Compass can't read it. You
  can still attach passages by hand."* Silent zero-passage extraction would be
  read as a bug.

## 9. Durability, backup, git mirror

- SQLite in WAL mode on a mounted volume; nightly `VACUUM INTO` snapshot plus
  Litestream-style continuous replication when hosted.

  > **Status, 2026-09-23.** Built: `pnpm snapshot` (a `VACUUM INTO` copy plus the
  > uploads, takeable while the instance serves) and `pnpm restore` (refuses half
  > a snapshot), with the drill in the suite (`durability` spec). **Not built, and
  > deferred until close to the first deployment:** running snapshots nightly,
  > getting them off the machine, continuous replication, and the quarterly
  > restore drill on the real host. Until then this bullet is the plan, not a
  > description.
- **Git mirror (UI spec §8.1)** runs as a *background job after* a freeze
  commits, never inside the freeze transaction. A failed push is retried with
  backoff, surfaced in settings, and never blocks governance. Restricted-visibility
  content is excluded from the mirror unless the community opts in explicitly.

  **Every community gets a local bare repository with no configuration**, and a
  downloadable git bundle; linking a remote adds a second destination and changes
  nothing about the contents. A mirror requiring a GitHub account would exclude
  the communities most likely to want data sovereignty, and one that could never
  leave the server would be a backup we keep for them rather than the promise in
  `docs/10` §1.3.

  Two details worth carrying: the commit author is a **service identity**, with
  the person named in the message body — a git author is an email address, and a
  public repository would carry it forever somewhere no erasure flow reaches. And
  git prints the whole remote URL, token included, in its error output, so
  failures are redacted before they are stored or logged and the rethrow
  deliberately carries no `cause`.
- **Full export** (JSON + Markdown + optional PDF, as one zip) is a background
  job with a signed, expiring download link — one hour, single-community,
  audit-logged on issue and on use, and deliberately *not* single-use, because
  single-use links are broken by every mail scanner between here and the
  recipient and the failure is indistinguishable from a bug. The signing key is
  derived from `BETTER_AUTH_SECRET` under its own domain separator rather than
  being a new required variable.

  The promise is that the bundle is readable **without us**, so the check for it
  is a plain test over the produced file with nothing serving — an e2e suite
  whose web server is running cannot demonstrate that.
- **Uploaded files are backed up with the database, not separately.** A restore
  that brings back decisions but loses the bylaws they were mapped from is a
  broken restore. The quarterly drill restores both and re-opens a mapped document.

---

## 10. Configuration

All server config is read through one typed, validated module
(`src/lib/server/config.ts`) that parses `process.env` with valibot at boot and
**fails to start** on a missing or malformed required variable. No `process.env`
access anywhere else.

```
# .env.example
PUBLIC_APP_URL=http://localhost:5173
ORIGIN=http://localhost:5173   # same address; required in production (see below)
DATABASE_URL=file:./data/compass.db
BETTER_AUTH_SECRET=            # 32+ random bytes, required
ADMIN_EMAILS=                  # comma-separated; platform admins (05-admin-console.md)
AI_PROVIDER=null               # null | google | openai-compatible
AI_MODEL=gemini-2.5-pro
AI_API_KEY=
AI_BASE_URL=
AI_MONTHLY_TOKEN_BUDGET=2000000   # per community, backstop
AI_USER_MONTHLY_TOKENS=300000     # per user — the primary control
AI_USER_DAILY_TASKS=25
MAX_UNZIP_MB=200
MAX_EXTRACT_PAGES=300
EXTRACT_TIMEOUT_S=120
EXTRACT_MAX_HEAP_MB=512        # heap ceiling for the extraction worker thread
BODY_SIZE_LIMIT=26M            # adapter-node's body ceiling; must clear MAX_UPLOAD_MB + 1 MB,
                               # or boot refuses — its 512 KB default rejects every real upload
UPLOAD_PER_USER_HOUR=20
UPLOAD_PER_USER_DAY=40
UPLOAD_PER_COMMUNITY_DAY=60
STORAGE_MB=2048
SMTP_URL=                      # smtps://user:pass@host:465; empty refuses every send
MAIL_FROM="RCOS Compass <no-reply@example.org>"
CONTACT_EMAIL=                 # the landing page's "Request pilot access"; empty hides it
UPLOAD_DIR=./data/uploads
MAX_UPLOAD_MB=25
LOG_LEVEL=info
```

**Nothing populates `process.env` for free.** The config module reads it
deliberately — scripts and tests that never boot SvelteKit read the same module —
but Vite loads `.env` into `import.meta.env`, SvelteKit exposes it through
`$env/*`, and neither writes to `process.env`. Only Node's own `--env-file`
does. So both kinds of entry point are told explicitly:

- **Vite** (`pnpm dev`, `pnpm build`) — a small plugin in `vite.config.ts` reads
  `.env` and fills any key `process.env` does not already have. It runs before
  SvelteKit's plugin, because SvelteKit reads configuration while resolving.
- **Plain node** (`pnpm preview`, `pnpm db:migrate`) — `--env-file-if-exists=.env`.
- **The container** — neither. Its configuration comes from the environment, and
  an image expecting a bundled `.env` would either ship secrets or start
  misconfigured. The same goes for the production build on Plesk: `node
  build/index.js` reads no `.env`, so the variables come from the panel, or the
  start command adds `--env-file` itself.

All three let a real environment variable win over the file, which is what
`--env-file` does. Without any of this the failure reads exactly like a missing
variable, which is how an hour goes into a `.env` that was correct all along —
it happened twice. `tests/unit/env-loading.test.ts` and
`tests/unit/package-scripts.test.ts` hold each half.

In development the boot check throws rather than exiting: a process that dies
takes the dev server with it, so every attempt to fix the `.env` would cost a
restart. In production it exits non-zero, which is the whole point.

**`ORIGIN` is not optional in production.** `adapter-node` builds `event.url`
from it, and left unset it assumes `http://localhost`. SvelteKit then compares
that against the browser's real `Origin` and refuses every form submission with
a bare 403 — no log line, no message. The config module therefore requires it in
production and requires it to equal `PUBLIC_APP_URL`, so the failure is a boot
error rather than an unexplained 403 on the first sign-in.


`ADMIN_EMAILS` is compared against the user's **verified** email, lower-cased and
trimmed, on every request — never cached in a session claim, so revoking an admin
is a restart, not a session hunt.

---

## 11. Observability

Structured JSON logs (pino) with `requestId`, `communityId`, `userId` on every
line; never log definition bodies, discussion text, or document contents.
`/healthz` returns build SHA, migration version, and DB reachability.
Unexpected errors are recorded **on this instance**, not sent to a third-party
tracker (P7): a scrubbed `error_report` row grouped by fingerprint, under the
request id, readable on `/admin/status` and swept after 30 days
(`src/lib/server/services/errors.ts`). Mail failures are recorded the same way.
A Sentry-compatible endpoint was the original plan; it was dropped because it
would have been one more sub-processor for a pilot that will not fill a page of
errors.

---

## 12. Product analytics

Privacy-first product, so: **no third-party analytics, no session recording, no
tracking cookies.** But shipping onboarding blind is also a choice, and a bad one.

The middle path: a handful of **funnel counters written to our own database** —
community created, setup interview completed, first document uploaded, first
mapping confirmed, first definition adopted, fifth definition adopted, first
export — aggregated per community, no per-member behavioural data, readable on
`/admin/status`. That is enough to answer "does onboarding work?" and nothing more.
If a self-hosted instance wants even that off, one env flag.

## 12a. Licensing, hosting, legal

Summarised here because they touch the build; the reasoning and the documents
they imply are in `10-legal-and-operations.md`.

- **App licence: PolyForm Noncommercial 1.0.0.** `LICENSE` at the repo root in
  P0, named in the footer and in every export. It is not an OSI open-source
  licence — the README says so plainly. Do not vendor GPL/AGPL dependencies.
- **Standard content licence: CC BY 4.0** (already set in the standard repo),
  carried in `standard/<id>/<version>/meta.yaml` and printed on exports and public
  pages. **Never copy code from the standard repo** — it is AGPL-3.0 and
  incompatible with this licence; Compass consumes its generated *data*, not its
  source (`10-legal-and-operations.md` §1.2a).
- **Hosting in the United States** (`10-legal-and-operations.md` §2), backups
  encrypted before they leave the server, a published sub-processor list.
- **The AI region is a real constraint, not a footnote.** German hosting with a
  US inference endpoint is a third-country transfer. Prefer an EU-region endpoint
  (Vertex `europe-west*` or an EU provider); if not, name the region on the screen
  where a steward enables AI. The provider interface in §4 makes this a config
  choice, which is exactly why it exists.
- **Product name: RCOS Compass.** Repo `rcos-compass`, package `rcos-compass`,
  `<title>`, and every member-facing string.

## 13. Decisions this document makes

| # | Decision | Alternative rejected |
|---|---|---|
| A1 | SvelteKit server load + form actions as the API; no separate API layer for MVP | tRPC / REST-first — would double the surface for one client |
| A2 | All logic in services, routes are thin | Logic in `+page.server.ts` — blocks Tauri, jobs, and testability |
| A3 | UUIDv7 text IDs, epoch-ms timestamps | Integer autoincrement — blocks Postgres and leaks counts |
| A4 | AI behind a provider interface, `null` provider in CI | Direct SDK calls — locks us to one vendor and breaks offline tests |
| A5 | Tenant from URL, never from session | Session-held active tenant — the classic cross-tenant leak |
| A6 | SMTP/Resend added to the stack | No email — invites and review nags are unshippable without it |
| A7 | SQLite-backed job table + in-process worker; **MVP is single-instance** | An external queue — unjustified for a pilot, and it would break the self-host story |
| A8 | `adapter-node` on a server with a real disk (Plesk + Node first, Docker secondary); path-based tenancy | Serverless — would force Postgres on day one and break the worker |
| A9 | AI off by default per community, provider terms shown on the enabling screen | AI on by default — sends governance drafts to a third party before anyone chose to |
| A10 | First-party funnel counters, no third-party analytics | Plausible/PostHog — more than we need; or nothing — ships onboarding blind |
| A11 | PolyForm Noncommercial for the app; the standard stays CC BY 4.0 in its own repo; consume its data, never its AGPL code | One licence for both — would either restrict the standard or give away the app |
| A12 | Mobile is a supported surface for every screen, not a read-only subset | Desktop-only working screens — would re-create the access asymmetry RCOS exists to remove |
| A13 | One FTS5 table with the tenant as a filtered column; the index written inside the transaction that changes a row | One table per community — makes isolation structural and the schema a function of how many communities signed up; or a background indexer — a decision unfindable for thirty seconds is one a member concludes did not save |
| A14 | The path's ordering is four weights in a versioned row, not a comparator in the source | A hand-tuned comparator with the reasoning in a comment — which is what P3 had, and exactly the shape where the explanation stops matching the behaviour |
| A15 | Reverse lookup returns citations and never an answer | A model over governance text — the one behaviour §1.3 promises never to have |
| A16 | Two gates on the public surface: the community's switch *and* the subject's visibility | Visibility alone — withdrawing a public presence would then mean unpublishing every artifact one at a time |
| A17 | Read services take an `Audience`, and the anonymous case carries a community id and nothing else | A `Ctx` with a placeholder user, which satisfies `requirePermission` and would hand an anonymous visitor every read path |
| A18 | Keys for export links and mirror credentials are derived from `BETTER_AUTH_SECRET` | New required variables — every existing deployment fails to boot for a feature it may never use; optional ones silently do nothing |
