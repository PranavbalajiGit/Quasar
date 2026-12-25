# Deployment and operations

Quasar is designed for a small private group (up to ten users). The simplest
correct deployment is one Node process with a persistent disk for the SQLite
file.

## Requirements

- Node.js **22.13 or newer** (for `node:sqlite`)
- npm 10+
- A host with a persistent filesystem and HTTPS, or a reverse proxy that
  terminates TLS
- Optional: a GitHub repository for scheduled ingestion

## Environment variables

Copy `.env.example` to `.env` (or configure the same keys in your host's secret
store). For production, set `NEXT_PUBLIC_APP_URL` to the public origin and
`CRON_SECRET` if you enable scheduled ingestion.

| Variable | Required | Purpose |
| -------- | -------- | ------- |
| `NEXT_PUBLIC_APP_URL` | Yes | Public origin, for example `https://quasar.example.com`. Used by same-origin checks and invite links. |
| `DATABASE_PATH` | Recommended | SQLite file path, for example `/var/lib/quasar/quasar.db`. Default is `./data/quasar.db`. |
| `CRON_SECRET` | For scheduling | Bearer secret required by `POST /api/cron/ingest`. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| `APP_ENV` | No | Set to `production` to require `INITIAL_ADMIN_PASSWORD` during seeding and to mark cookies Secure. |
| `INITIAL_ADMIN_*` | First boot | Bootstrap admin email, password, and name used by `npm run db:seed`. |
| `GITHUB_TOKEN` | No | Raises GitHub API limits. Server-only. |
| `HUGGINGFACE_TOKEN` | No | Raises Hugging Face API limits. Server-only. |
| `LLM_*` | No | Optional OpenAI-compatible summarization. Leave `LLM_API_KEY`/`LLM_MODEL` empty to disable. |
| `INGESTION_BATCH_SIZE` | No | Maximum items per source per run (default 40). |
| `INGESTION_MAX_RETRIES` | No | HTTP retry count (default 2). |
| `BACKUP_DIR` | No | Target directory for `npm run db:backup` (default `./backups`). |

Secrets belong in the host's environment or secret manager. Never put them in
`NEXT_PUBLIC_*` variables, client components, or source control.

## First deploy

```bash
npm ci
npm run db:migrate
APP_ENV=production INITIAL_ADMIN_EMAIL=you@example.com \
  INITIAL_ADMIN_PASSWORD='a-long-random-password' npm run db:seed
npm run build
npm start
```

The seed command is safe to re-run. In production it refuses to create the
initial admin unless `INITIAL_ADMIN_PASSWORD` is set. Sample items are only
created by the seed script; they are marked `metadata.seed = true` and labelled
as sample content in the UI. Delete them before inviting real readers if you do
not want them:

```sql
DELETE FROM items WHERE json_extract(metadata, '$.seed') = 1;
```

Use a persistent volume for `DATABASE_PATH` (and therefore for `data/`). Do not
deploy to a platform whose filesystem is ephemeral. For serverless platforms
such as Vercel, the SQLite file would reset on every deployment or cold start;
choose a persistent container/VM or migrate the data layer to hosted Postgres
before using them.

## Scheduled ingestion

The workflow `.github/workflows/ingestion.yml` runs every four hours and on
manual dispatch. Add two repository secrets (**Settings → Secrets and variables
→ Actions**):

| Secret | Value |
| ------ | ----- |
| `QUASAR_APP_URL` | Public base URL, for example `https://quasar.example.com` (a repository variable of the same name or the legacy `QUASER_APP_URL` secret is also accepted) |
| `CRON_SECRET` | Same value configured on the server |

If either secret is missing, the workflow skips ingestion with a warning and a
job summary naming the missing secret(s) instead of failing the scheduled run.
The summary also includes the endpoint's response when ingestion does run.

The job calls:

```http
POST /api/cron/ingest
Authorization: Bearer <CRON_SECRET>
```

Responses: `200` for success/partial, `409` if another run holds the lock, `401`
for a bad secret, and `503` if `CRON_SECRET` is missing on the server. GitHub's
schedule is best-effort; the endpoint is idempotent, and the database lock makes
overlapping calls safe. A `409` response is logged as a warning rather than
failing the job. Adjust the cron expression to match source poll
intervals. Admins can also click **Run ingestion** in the admin panel.

## HTTPS and reverse proxy

Put the app behind Caddy, nginx, or your platform's load balancer. Forward
`X-Forwarded-For` so login rate limiting sees real client addresses. Set
`NEXT_PUBLIC_APP_URL` to the external HTTPS origin and leave
`NEXT_PUBLIC_APP_URL` unset in the browser bundle only if you intentionally rely
on the request origin.

Example Caddy site:

```caddy
quasar.example.com {
  reverse_proxy 127.0.0.1:3000
}
```

## Health checks

`GET /api/health` returns:

```json
{
  "ok": true,
  "service": "quasar",
  "database": "ok",
  "items": 34,
  "lastRefresh": "2026-12-13T08:00:00.000Z",
  "lastRun": { "status": "success", "started_at": "...", "finished_at": "..." }
}
```

Use it for uptime checks. It returns `503` when the database cannot be queried.

## Backups and restore

Create a consistent snapshot while the app is running:

```bash
npm run db:backup
```

This uses SQLite `VACUUM INTO`, which includes WAL contents and produces a
standalone `.db` file in `BACKUP_DIR` (default `./backups`, git-ignored). Copy
snapshots off the host. A daily backup is enough for a ten-person feed; keep at
least seven.

Restore:

1. Stop the app.
2. Move the current database aside (including any `-wal` and `-shm` files).
3. Copy the chosen backup to `DATABASE_PATH`.
4. Start the app and check `/api/health`.

Test a restore on a staging copy before relying on it.

## Upgrades

```bash
git pull
npm ci
npm run db:migrate
npm run build
# restart the process
```

Migrations are append-only in `src/lib/db/schema.ts` and recorded in
`schema_migrations`. Back up before upgrading. Never edit an already-applied
migration.

## Moving to PostgreSQL

The SQL is intentionally portable, but `node:sqlite` APIs are synchronous and
Postgres drivers are asynchronous. A migration involves:

1. Replacing `src/lib/db/index.ts` with a Postgres client that keeps the same
   `prepare/get/all/run` or a small promise-based query helper.
2. Converting placeholder syntax (`?` → `$1…`) and `strftime` defaults to
   `now()`.
3. Adding a `tsvector` column/index and replacing the tokenized `LIKE` block in
   `src/lib/feed.ts` with a full-text predicate.
4. Running the same schema through a Postgres migration tool.
5. Moving `user_item_state` and `user_preferences` without change; both already
   have per-user uniqueness constraints.

Keep the adapter, filter, and authorization contracts unchanged so the UI and
tests continue to apply.

## Troubleshooting

| Symptom | Check |
| ------- | ----- |
| `ExperimentalWarning: SQLite` | Expected with `node:sqlite`; harmless. |
| App boots but feed is empty | Run `npm run db:seed`, then sign in. Admins can also run ingestion. |
| Login always says incorrect | Confirm the user is active and the seed admin password. Disabled users cannot sign in. |
| `403 Invalid request origin` | `NEXT_PUBLIC_APP_URL` must match the browser origin, including scheme. |
| Workflow says "Missing GitHub repository secret(s)" | Add `QUASAR_APP_URL` and/or `CRON_SECRET` in repository secrets; the old `QUASER_APP_URL` name is also accepted for the URL. |
| Cron returns `503` | `CRON_SECRET` is missing on the server. |
| Cron returns `401` | GitHub secret and server secret differ. |
| Cron returns `409` | A run is already in progress. Wait for it to finish (the workflow treats this as a warning). |
| Source shows an error | Open **Admin → Runs** for the sanitized message; check the URL and rate limits. |
| Database is locked | Multiple processes are writing the same SQLite file. Run one app process per database. |
| Build fails on `node:sqlite` | Use Node 22.13+; the project requires it. |

See [operations.md](./operations.md) for local setup and routine tasks, and
[architecture.md](./architecture.md) for the data model and security design.
