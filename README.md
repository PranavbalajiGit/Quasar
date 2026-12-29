# Quasar

Quasar is a private, invite-only AI intelligence feed for a small group (up to 10 users). It collects AI developments from trusted public sources, normalizes them into a shared format, deduplicates and ranks them, and presents them in a clean, searchable reading experience.

It is an independent implementation inspired by the *product experience* of a curated AI news feed. It does not copy AlphaSignal branding, proprietary content, design assets, or private APIs. Quasar only uses official APIs, RSS/Atom feeds, and other permitted public endpoints.

## What Quasar does

- **Aggregates AI signal in one place.** Pulls updates from arXiv, Hugging Face, GitHub, TLDR AI, and configured official RSS/Atom feeds (OpenAI, Google DeepMind, Hugging Face blog by default).
- **Normalizes every source.** Source adapters map provider-specific payloads into a common item shape (title, summary, source, type, topics, dates, canonical URL, metadata).
- **Deduplicates and ranks.** Items are upserted by canonical identity, near-duplicates are merged conservatively, and the feed is ranked by recency, source priority, and topic relevance.
- **Supports real reading workflows.** Users can search, filter by source/type/topic/date/read/bookmark state, open original links, save bookmarks, mark items read/unread, and tune personal topic preferences.
- **Runs safely for a small private group.** Access is invite-only with server-side sessions, role checks, origin checks on mutating routes, rate limiting on sensitive endpoints, and no secrets in the browser.
- **Stays useful when optional services are missing.** Ingestion is source-fault-tolerant, and AI summarization is optional; rule-based summaries/tags are used when LLM enrichment is disabled or unavailable.

## Core features

### Feed
- Unified feed with title, summary, source, content type, topic tags, published/ingested dates, and original link.
- Featured lead item plus a scannable stream layout.
- Server-side search and combinable filters (content type, source, topic, date range, read/unread, bookmarks).
- Cursor-style pagination (“Load more”) with stable ordering.
- Per-user read/bookmark state and topic preferences that influence ranking.

### Sources and ingestion
- Adapter-based ingestion (`src/lib/ingestion/adapters/*`) with a shared registry and normalized contract.
- Built-in adapters: arXiv API, GitHub search API, Hugging Face models/datasets/papers endpoints, and generic RSS/Atom.
- Manual ingestion from the admin panel or CLI.
- Scheduled ingestion via `POST /api/cron/ingest` (bearer `CRON_SECRET`) and `.github/workflows/ingestion.yml`.
- Per-source/per-run logging, partial-failure handling, and a DB-backed ingestion lock to avoid overlapping runs.

### Developers (`/developers`)
- Signed-in users can view and read developer profiles (name, role, bio, portrait, LinkedIn link).
- Portraits show the uploaded photo when present, otherwise a “Photo not updated” placeholder.
- Read-only for regular users; only administrators can edit details or upload/remove photos.

### Admin
- Admin-only dashboard for source health, recent run history, and manual “Run ingestion”.
- Enable/disable sources and add RSS/Atom sources.
- Invite users (copyable invite link) and disable/reactivate accounts.
- Edit developer directory details and upload/remove portrait photos (JPEG, PNG, WebP, GIF up to 5 MB, stored in SQLite).
- Seed/reset utilities for local setup.

### Auth and privacy
- No public registration. First admin is bootstrapped by `npm run db:seed` / `npm run setup`.
- Passwords hashed with scrypt; sessions are random tokens stored as SHA-256 hashes in SQLite.
- Session cookie: `quasar_session` (httpOnly, SameSite=Lax, secure in production).
- All protected data access and mutations are enforced server-side.

## Tech stack

- **App:** Next.js 15 (App Router), React 19, TypeScript
- **Styling/UI:** Tailwind CSS v4, Lucide icons, Sonner toasts, custom “newsroom” theme with light/dark mode
- **Data:** local SQLite via Node’s built-in `node:sqlite` (no external DB service required)
- **Validation:** Zod
- **Tests:** Vitest (unit/integration with mocked external APIs)
- **Scheduling/CI:** GitHub Actions (`ci.yml`, `ingestion.yml`)

### Architecture notes

Quasar runs as a single Next.js application. Route handlers and server components read/write through a small data layer over SQLite; ingestion adapters fetch public source data and feed a normalization/dedupe/upsert pipeline.

The MVP uses tokenized SQL `LIKE` search (Node’s SQLite build here does not expose FTS5). The query boundary is isolated in `src/lib/feed.ts` so it can be swapped for Postgres full-text search later. See [docs/architecture.md](docs/architecture.md) and [docs/deployment.md](docs/deployment.md).

## Getting started

### Prerequisites

- Node.js **>= 22.13** (required for built-in `node:sqlite`)
- npm

### Install and run

```bash
npm install
cp .env.example .env   # optional; defaults work for local development
npm run setup          # migrate + seed
npm run dev            # http://localhost:3000
```

`npm run setup` is non-destructive. In non-production environments it also creates demo accounts:

| Role  | Email                 | Password       |
|-------|-----------------------|----------------|
| Admin | `admin@quasar.local`  | `quasar-admin` |
| User  | `reader@quasar.local` | `quasar-reader` |

Demo/seed sample content is labeled **Sample** in the UI (`metadata.seed = true`). For a clean slate, run `npm run db:reset` (destructive).

## Configuration

Copy `.env.example` to `.env`. Quasar runs with no paid services.

| Variable | Purpose | Default |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Public app URL / origin check reference | `http://localhost:3000` |
| `APP_ENV` | Environment label | `development` |
| `DATABASE_PATH` | SQLite database path | `./data/quasar.db` |
| `BACKUP_DIR` | Backup output directory (`npm run db:backup`) | `./backups` |
| `INITIAL_ADMIN_EMAIL` | First admin email (used by seed) | `admin@quasar.local` |
| `INITIAL_ADMIN_PASSWORD` | First admin password (used by seed) | `quasar-admin` |
| `INITIAL_ADMIN_NAME` | First admin display name | `Quasar Admin` |
| `GITHUB_TOKEN` | Optional GitHub API token for higher rate limits | empty |
| `HUGGINGFACE_TOKEN` | Optional Hugging Face token | empty |
| `LLM_PROVIDER` / `LLM_API_KEY` / `LLM_MODEL` / `LLM_BASE_URL` | Optional OpenAI-compatible summarization | empty / OpenAI base URL |
| `INGESTION_BATCH_SIZE` | Max items handled per source run | `40` |
| `INGESTION_MAX_RETRIES` | Retry count for fetches | `2` |
| `CRON_SECRET` | Bearer secret for `POST /api/cron/ingest` | empty |

## Scripts

```bash
npm run dev          # Start local dev server
npm run build        # Production build
npm run start        # Start production server
npm run lint         # ESLint (zero warnings)
npm run typecheck    # TypeScript check
npm test             # Vitest test suite

npm run db:migrate   # Apply SQL migrations
npm run db:seed      # Seed admin/sources/topics (+ demo data in non-prod)
npm run db:reset     # Destructive reset + migrate + seed
npm run db:backup    # Consistent SQLite backup via VACUUM INTO
npm run setup        # migrate + seed

npm run ingest       # Run ingestion from the CLI
```

## Project structure

```text
src/
  app/                 # Next.js App Router pages and route handlers
    (app)/             # Authenticated app (feed, bookmarks, item, developers, preferences, admin)
    api/               # JSON + cron endpoints
    login/, invite/    # Public auth entry points
  components/          # UI components (app shell, feed, item, developers, admin, auth)
  lib/
    auth/              # Password hashing, sessions, request guards
    db/                # SQLite connection, schema/migrations
    ingestion/         # Adapters, normalization, dedupe/upsert pipeline, run logging
    developers.ts      # Developer directory details and photo storage
    feed.ts            # Feed query/filter/pagination/personalization
    user-data.ts       # Users/invites/preferences data access
scripts/               # migrate/seed/reset/backup/ingest CLIs
tests/                 # Vitest coverage + fixtures
docs/                  # Architecture, source integration, deployment, operations
.github/workflows/     # CI and scheduled ingestion
```

## Testing and verification

The test suite uses mocks/fixtures and does not call live external APIs.

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Current automated coverage includes adapter parsing, normalization, ranking, ingestion/dedupe behavior, auth/session logic, and API authorization/feed behavior.

## Operations

- **Manual ingestion:** Admin panel button, or `npm run ingest`.
- **Scheduled ingestion:** Configure `CRON_SECRET` and `QUASAR_APP_URL` as GitHub Actions repository secrets for `.github/workflows/ingestion.yml` (the workflow skips with a warning and names any missing secrets), or call `POST /api/cron/ingest` with `Authorization: Bearer <CRON_SECRET>`.
- **Health check:** `GET /api/health`.
- **Backups:** `npm run db:backup` creates a consistent SQLite snapshot.

Operational details, source troubleshooting, and deployment notes are in [docs/operations.md](docs/operations.md) and [docs/deployment.md](docs/deployment.md).

## Source and content notes

- Verified default sources: arXiv, Hugging Face, GitHub, TLDR AI, OpenAI News RSS, Google DeepMind Blog RSS, Hugging Face Blog RSS.
- Anthropic’s RSS endpoint returned 404 during development and is not configured by default.
- Admins can add RSS/Atom sources through the admin panel.
- Quasar stores metadata, short summaries/excerpts, and links to originals; it does not copy full copyrighted articles.

## Documentation

- [Architecture](docs/architecture.md)
- [Adding a source](docs/adding-a-source.md)
- [Deployment](docs/deployment.md)
- [Operations](docs/operations.md)
