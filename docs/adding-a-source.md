# Adding a source

There are two paths: add a public RSS/Atom feed in the admin UI, or write a
specialized adapter for a JSON API.

## 1. Generic RSS or Atom feed (no code)

1. Sign in as an admin and open **Admin → Sources**.
2. Enter a display name, a lowercase key, the feed URL, and a priority from 1
   (highest) to 10.
3. Choose `rss` or `atom`.
4. Save, then run **Run ingestion** and inspect the per-source result.

Admin-added feeds use `RssAdapter`, which accepts RSS 2.0, RSS 1.0/RDF, and
Atom entries, including `content:encoded`, author/creator, categories, and
enclosure images. A feed that returns zero usable entries is treated as a
failure rather than silently succeeding.

Prefer official feeds. Do not scrape pages that forbid it, and do not add feeds
that require a login. Check the source's terms and rate limits first.

## 2. Specialized API adapter

Use this when an API needs pagination, authentication, or non-feed JSON.

### Implement the contract

Create `src/lib/ingestion/adapters/my-source.ts`:

```ts
import type { NormalizedItem } from "@/types";
import { type AdapterContext, type SourceAdapter } from "../base";
import { fetchJson } from "../http";
import { inferContentType, normalizeItem, sourceDefaultContentType } from "../normalize";

interface MyApiItem {
  id: string;
  title: string;
  url: string;
  body?: string;
  published_at?: string;
}

export class MySourceAdapter implements SourceAdapter {
  key = "my-source";

  async fetchItems({ source, limit }: AdapterContext): Promise<NormalizedItem[]> {
    const url = new URL("/v1/items", source.base_url ?? "https://api.example.com");
    url.searchParams.set("limit", String(Math.min(limit, 50)));

    const payload = await fetchJson<{ items?: MyApiItem[] }>(url.toString(), {
      headers: process.env.MY_SOURCE_TOKEN
        ? { Authorization: `Bearer ${process.env.MY_SOURCE_TOKEN}` }
        : {},
    });

    const rows = payload.items ?? [];
    if (rows.length === 0) throw new Error("My Source returned no items");

    return rows.map((row) => {
      const text = `${row.title} ${row.body ?? ""}`;
      return normalizeItem({
        sourceKey: source.key,
        externalId: row.id,
        url: row.url,
        title: row.title,
        summary: row.body,
        contentType: inferContentType(text, sourceDefaultContentType(source)),
        publishedAt: row.published_at,
        metadata: { apiId: row.id },
        topicHints: ["llms"],
      });
    });
  }
}
```

`normalizeItem` performs HTML stripping, URL canonicalization (tracking
parameters, arXiv/GitHub special cases), summary truncation, topic
classification, and date fallback. Use it instead of constructing
`NormalizedItem` by hand.

### Register it

In `src/lib/ingestion/registry.ts`:

```ts
import { MySourceAdapter } from "./adapters/my-source";

const specialized: Record<string, SourceAdapter> = {
  arxiv: new ArxivAdapter(),
  github: new GitHubAdapter(),
  huggingface: new HuggingFaceAdapter(),
  "my-source": new MySourceAdapter(),
};
```

The key must match the `sources.key` column. Register the source in the database
with `source_type = 'api'`; this is normally done through a migration or seed
entry, because the admin form only adds RSS/Atom feeds.

Add a seed entry in `src/lib/seed-data.ts` if the source should exist for every
new install:

```ts
{
  key: "my-source",
  name: "My Source",
  sourceType: "api",
  baseUrl: "https://api.example.com",
  feedUrl: null,
  priority: 5,
  pollIntervalMinutes: 360,
},
```

### Test it without the network

Add a fixture under `tests/fixtures/` and stub `fetch`:

```ts
vi.stubGlobal(
  "fetch",
  vi.fn(async () => Response.json({ items: [{ id: "1", title: "Example", url: "https://example.com/a" }] })),
);

const items = await new MySourceAdapter().fetchItems({
  source: makeSource({ key: "my-source", source_type: "api" }),
  limit: 10,
});

expect(items[0].canonicalUrl).toBe("https://example.com/a");
```

Cover: successful parsing, empty response (must throw), malformed JSON (must
throw), and partial endpoint failure if the adapter calls multiple endpoints.
Tests must not call live APIs.

### Failure and logging behavior

- Throwing from `fetchItems` fails only that source. Other sources finish.
- The error is sanitized, truncated to 500 characters, and stored on
  `sources.last_error` and the run log.
- A source that returns some items and then fails should return the items it
  has; the pipeline records a `partial` source status if any upserts succeeded.
- Re-running ingestion is safe. Match on a stable external id and a canonical
  URL so repeats update instead of duplicate.

### Tokens and rate limits

Read optional tokens from server-only environment variables (for example
`GITHUB_TOKEN`, `HUGGINGFACE_TOKEN`, `MY_SOURCE_TOKEN`). Never expose them to
the browser or commit them. `fetchText` applies a 15-second timeout, bounded
retries with exponential backoff, and honors `Retry-After` for 429/503.
Configure retries with `INGESTION_MAX_RETRIES` (default 2).

## 3. Verify

```bash
npm test
npm run typecheck
npm run lint
npm run ingest
```

Then open **Admin → Runs** and confirm the source appears with a `success` or
`partial` status and sensible counts. Use the source health table to spot a
`last_error` after the next scheduled run.
