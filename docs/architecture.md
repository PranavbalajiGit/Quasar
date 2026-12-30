# Architecture

Quasar is a single Next.js application backed by a local SQLite database. It is
deliberately small: one deployable unit serves the UI, the API routes, and the
ingestion pipeline.

## Stack and trade-offs

| Concern        | Choice                                       | Why |
| -------------- | -------------------------------------------- | --- |
| UI + API       | Next.js 15 App Router, React 19, TypeScript  | Server components keep authorization and queries on the server; one deployment unit. |
| Styling        | Tailwind CSS v4                              | Small design system without a component-library dependency. |
| Database       | SQLite through Node's built-in `node:sqlite` | Zero service to provision, synchronous queries, trivial backups, ideal for ≤10 users. |
| Auth           | Invite-only sessions                         | No public sign-up surface. Password hashing with scrypt; session tokens are random and stored hashed. |
| Ingestion      | TypeScript adapter registry                  | Adapters run in-process and share normalization, dedupe, and logging. |
| Scheduling     | GitHub Actions → `/api/cron/ingest`          | No always-on worker required; the endpoint is authenticated and lock-protected. |
| Search         | Server-side tokenized `LIKE`                 | `node:sqlite` does not ship FTS5 here. The query contract is isolated so a Postgres/tsvector deployment can replace it. |

The README's reference stack suggests Supabase/Postgres and a separate Python
worker. Quasar keeps the same functional architecture but collapses it into one
Node process so it runs with `npm install && npm run setup` and no paid accounts.
See [deployment.md](./deployment.md) for the Postgres migration path.

## Directory map

```text
src/
  app/
    (app)/              authenticated shell: feed, bookmarks, item, preferences, admin
    api/                auth, feed, item state, preferences, admin, cron, health
    login/, invite/      unauthenticated entry points
  components/           feed, filters, item actions, admin panel, preferences, shell
  lib/
    auth/               password hashing, sessions, origin checks
    db/                 node:sqlite wrapper, schema, migrations
    ingestion/          HTTP, adapters, normalization, dedupe, run pipeline
    feed.ts             filters, search, pagination, per-user state
    ranking.ts          transparent relevance scoring
    user-data.ts        sources, users, invites, admin queries
  types/                shared contracts
tests/                  adapter, ingestion, auth, authorization, feed tests
scripts/                migrate, seed, reset, ingest
docs/                   architecture, adding a source, deployment, operations
```

## Request flow

1. Middleware-free pages call `requireUser()` / `requireAdmin()` from
   `src/lib/auth/session.ts`. These read the `quasar_session` cookie, hash the
   token, and join `sessions` to `users`. Inactive and expired sessions resolve
   to `null`.
2. Server components call `getFeed`, `getItem`, or admin queries with the
   session user's id. Per-user state is always joined in SQL, never supplied by
   the browser.
3. Browser mutations POST to route handlers. Each handler validates the JSON
   body with Zod, checks the request origin, re-checks the session and role on
   the server, and then writes to the database.
4. Mutations return small JSON payloads; the client shows a toast and calls
   `router.refresh()` to re-render server data.

## Data model

- `users`, `sessions`, `invites` — invite-only identity. `sessions.token_hash`
  is unique; raw tokens exist only in the httpOnly cookie.
- `sources` — keyed feed/API definitions with priority, poll interval, and last
  attempt/success/error timestamps.
- `items` — normalized content. `canonical_url` is unique; `(source_id,
  external_id)` has a partial unique index. `metadata` stores source-specific
  details and cross-source references.
- `topics`, `item_topics` — controlled taxonomy and item tags.
- `user_item_state` — `(user_id, item_id)` primary key plus read/bookmark flags.
- `user_preferences` — one row per user; arrays are JSON text.
- `ingestion_runs`, `source_run_logs` — run history and per-source outcomes.
- `locks` — a single row named `ingestion` prevents overlapping runs.
- `developers` — developer directory profiles (name, role, bio, LinkedIn URL) with
  optional portrait photo bytes (`photo_data` BLOB and `photo_mime`) stored in SQLite.
- `schema_migrations` — applied migration versions.

Foreign keys are enabled. Every write that must be atomic uses
`db.transaction()`; nested calls use savepoints.

## Feed, search, and ranking

`parseFeedFilters` is the single parser for query strings. Unknown values fall
back to safe defaults, page size is clamped, and filters combine with `AND`.
`buildWhere` compiles type, source, topic, date, read state, bookmark, relevance,
search, and muted-preference filters into one parameterized query. Pagination is
a real `LIMIT/OFFSET` pair with a count query for `hasMore`.

Search splits the query into lowercase tokens of at least two characters and
requires each token to match the title, summary, author, organization, source
name, or a topic name. This is evaluated on the server, never in the browser.
For a Postgres deployment, replace the token `LIKE` block with a `tsvector`
predicate while preserving `parseFeedFilters` and `getFeed`'s result shape.

`scoreItem` is a transparent 0–100 baseline: recency with a 48-hour half-life,
source priority, content-type weight, bounded engagement, summary length,
release language, and an optional adapter relevance hint. "Latest" sort ignores
the score entirely. "Top" adds a small per-user boost for preferred types and
topics. No opaque model is required.

## Ingestion pipeline

`runIngestion` in `src/lib/ingestion/run.ts`:

1. Acquires the `ingestion` lock (stale locks expire after 10 minutes).
2. Loads enabled sources ordered by numeric priority.
3. Skips a source still inside its poll interval unless the run is forced.
4. Calls the registered adapter; each adapter fetch is wrapped in its own
   try/catch so one failure cannot roll back another source.
5. Normalizes items (HTML stripping, URL canonicalization, type inference,
   topic classification, summary truncation).
6. Upserts inside a transaction: match by `(source_id, external_id)`, then by
   `canonical_url`; cross-source duplicates are skipped and recorded in
   `metadata.relatedSources`; near-duplicate titles within 48 hours are skipped.
7. Optionally enriches brand-new items with an OpenAI-compatible summary when
   `LLM_API_KEY` and `LLM_MODEL` are set. Failure always falls back to source
   text.
8. Writes per-source logs, source health timestamps, and the run summary, then
   releases the lock.

Adapters implement `SourceAdapter.fetchItems({ source, limit })` and return
`NormalizedItem[]`. The registry routes RSS/Atom sources to `RssAdapter` and
known API sources to specialized adapters. See
[adding-a-source.md](./adding-a-source.md).

## Security model

- Invite-only: there is no registration endpoint. Admins create invites; tokens
  are hashed before storage, expire after seven days, and are single-use.
- Passwords use scrypt with a per-password salt. Verification is constant-time.
- Session cookies are httpOnly, SameSite=Lax, and Secure in production. Only the
  SHA-256 hash of the token is stored.
- Every admin route re-checks `role === "admin"` server-side. UI visibility is
  never the authorization boundary.
- Cookie-authenticated mutations reject a mismatched `Origin`. Scheduled
  ingestion requires a constant-time bearer secret.
- All request bodies are Zod-validated. User ids for item state and preferences
  come from the session, never the body.
- Login and invite acceptance are rate-limited in-process. This is adequate for
  ten users; use a shared store if the app is ever horizontally scaled.
- Source errors are truncated and URLs are stripped of credentials and token
  query parameters before logging.

## Deferred

- FTS5/tsvector search: blocked by the chosen SQLite build; the query seam is
  ready for PostgreSQL.
- Email delivery for invites: admins copy the invite link manually.
- Background queue: ingestion runs synchronously inside a route with a 60-second
  `maxDuration`. For larger source sets, move `runIngestion` into a worker and
  keep the same lock and logging contracts.
