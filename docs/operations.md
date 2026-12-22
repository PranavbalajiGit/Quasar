# Operations

## Local setup

```bash
npm install
copy .env.example .env      # Windows
# cp .env.example .env      # macOS/Linux
npm run setup               # migrate + seed
npm run dev                 # http://localhost:3000
```

Non-production seeds create two accounts:

| Role | Email | Password |
| ---- | ----- | -------- |
| Admin | `admin@quasar.local` | `quasar-admin` |
| Reader | `reader@quasar.local` | `quasar-reader` |

Override the admin with `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD`, and
`INITIAL_ADMIN_NAME`. The reader account is only created outside production.
Change or remove these credentials before exposing the app.

Sample items are marked with `metadata.seed = true`, show a **Sample** badge, and
are called out in the feed banner. They exist so the UI, filters, and bookmarks
can be tested before the first live ingestion.

## Commands

| Command | Purpose |
| ------- | ------- |
| `npm run dev` | Development server with hot reload |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Vitest suite (mocked external APIs) |
| `npm run test:watch` | Watch mode |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint, zero warnings |
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:seed` | Ensure sources, topics, admin, demo data |
| `npm run db:reset` | Delete and recreate the database (destructive) |
| `npm run db:backup` | Write a consistent snapshot to `backups/` |
| `npm run ingest` | Run ingestion from the CLI |

## First run checklist

1. Set `NEXT_PUBLIC_APP_URL` to the real origin.
2. Set `DATABASE_PATH` to a persistent path.
3. Set `CRON_SECRET` and add the matching GitHub repository secret.
4. Run migrations and seed an admin.
5. Sign in, open **Admin → Sources**, and confirm the seven default sources.
6. Click **Run ingestion** and inspect the per-source result.
7. Open **Admin → Users** and create an invite for each reader.
8. Send the invite link; each link expires after seven days and works once.
9. Confirm the feed, search, filters, bookmarks, read state, and preferences.
10. Confirm `/api/health` reports `ok: true`.

## Invites and users

- Invites are created in **Admin → Users**. The admin copies the link manually;
  Quasar does not send email.
- Accepting an invite creates the account, marks the invite used, and starts a
  session. Tokens are stored hashed, so a lost link can be reissued by creating a
  new invite for the same email.
- Disabling a user immediately deletes their sessions. Re-enabling allows a new
  sign-in. The last active admin cannot be disabled, and admins cannot disable
  themselves.
- The product target is ten users; there is no hard-coded cap, but SQLite and
  in-process rate limiting assume a single small instance.

## Routine checks

- **Admin → Runs**: latest status, items created/updated/skipped, errors, and a
  per-source log. A `partial` run means at least one source failed while others
  succeeded.
- **Admin → Sources**: enabled state, last success, and last error. Toggle a
  noisy or broken source off without deleting its items.
- **`/api/health`**: database reachability, item count, last successful source
  refresh, and last run.
- Run `npm run db:backup` daily if the host does not snapshot the disk.

## Ingestion behavior

- Runs are triggered by GitHub Actions, the admin button, or `npm run ingest`.
- A source is skipped when it is still inside its `poll_interval_minutes` unless
  the run is forced (admin, cron, and CLI all force).
- One source failing never stops the others.
- Repeated runs do not duplicate items: `(source_id, external_id)` and
  `canonical_url` are unique, and near-duplicate titles within 48 hours are
  skipped. Cross-source duplicates keep one primary item and record the other
  source in `metadata.relatedSources`.
- Optional LLM summaries only apply to new items, only when configured, and
  never block ingestion. Remove `LLM_API_KEY`/`LLM_MODEL` to disable them.

## Backups

```bash
npm run db:backup
```

`VACUUM INTO` produces a consistent standalone database even with WAL enabled.
Store copies off-host. To restore, stop the app, replace `DATABASE_PATH`
(and remove stale `-wal`/`-shm` files), then restart. See
[deployment.md](./deployment.md#backups-and-restore).

## Resetting local data

```bash
npm run db:reset
```

This deletes the SQLite file and its WAL files, then recreates schema, sources,
topics, sample items, and the demo accounts. Never run it against production.

## Debugging a source

1. **Admin → Runs** shows the sanitized error and counts for the last run.
2. Reproduce the fetch from the CLI:

   ```bash
   npm run ingest
   ```

3. Test the feed URL with `curl -I` and `curl` to confirm status, content type,
   and that it returns entries. Check rate limits and whether a token is needed.
4. For an API adapter, add or update a fixture-backed test under `tests/` and
   run `npm test`.
5. If the source is permanently dead, disable it in the admin panel rather than
   deleting it, so history remains readable.

## Security checks before sharing

- [ ] `NEXT_PUBLIC_APP_URL` is the HTTPS origin.
- [ ] `CRON_SECRET` is long, random, and set in both places.
- [ ] Demo accounts and sample items are removed if not wanted.
- [ ] The initial admin password has been changed (create a new admin, then
      disable the bootstrap one) or was set from a strong secret.
- [ ] `data/`, `.env`, and `backups/` are not committed.
- [ ] `/api/health` and the login page are the only unauthenticated endpoints
      you expect (`/login`, `/invite/<token>`, and `/api/auth/*` are public by
      design).
- [ ] Backups are stored off-host.
