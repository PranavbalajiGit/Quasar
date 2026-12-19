import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DB } from "@/lib/db";
import { createTestDb } from "@/lib/db";
import { sanitizeError } from "@/lib/ingestion/base";
import { runIngestion, upsertItem } from "@/lib/ingestion/run";
import { TOPIC_TAXONOMY } from "@/lib/taxonomy";
import type { Source } from "@/types";
import { fixture } from "./support";

let db: DB;

function insertTopics(target: DB): void {
  const insert = target.prepare(
    "INSERT OR IGNORE INTO topics (id, slug, name, description) VALUES (?, ?, ?, ?)",
  );
  for (const topic of TOPIC_TAXONOMY) {
    insert.run(crypto.randomUUID(), topic.slug, topic.name, topic.description);
  }
}

interface SourceInput {
  key: string;
  feedUrl?: string | null;
  sourceType?: "rss" | "atom" | "api";
  priority?: number;
  enabled?: boolean;
  pollIntervalMinutes?: number;
  lastSuccessAt?: string | null;
  lastError?: string | null;
}

function insertSource(input: SourceInput): Source {
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO sources (
       id, key, name, source_type, base_url, feed_url, is_enabled,
       poll_interval_minutes, priority, last_success_at, last_error
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.key,
    input.key,
    input.sourceType ?? "rss",
    "https://example.com",
    input.feedUrl ?? `https://example.com/${input.key}.xml`,
    input.enabled === false ? 0 : 1,
    input.pollIntervalMinutes ?? 240,
    input.priority ?? 5,
    input.lastSuccessAt ?? null,
    input.lastError ?? null,
  );
  return db.prepare("SELECT * FROM sources WHERE id = ?").get(id) as Source;
}

function itemCount(): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM items").get() as { n: number }).n;
}

function stubRss(body = fixture("rss.xml"), onUrl?: (url: string) => void) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    onUrl?.(url);
    return new Response(body, { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  db = createTestDb();
  insertTopics(db);
  delete process.env.LLM_API_KEY;
  delete process.env.LLM_MODEL;
});

afterEach(() => {
  db.close();
  vi.unstubAllGlobals();
});

describe("runIngestion", () => {
  it("fetches a feed, normalizes it, and records a successful run", async () => {
    const source = insertSource({ key: "test-feed" });
    const fetchMock = stubRss();

    const result = await runIngestion(db, { triggeredBy: "test", force: true, limitPerSource: 10 });

    expect(result.status).toBe("success");
    expect(result.created).toBe(2);
    expect(result.updated).toBe(0);
    expect(result.errors).toBe(0);
    expect(result.runId).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(itemCount()).toBe(2);

    const run = db.prepare("SELECT * FROM ingestion_runs WHERE id = ?").get(result.runId) as {
      status: string;
      items_created: number;
      error_count: number;
      finished_at: string | null;
    };
    expect(run).toMatchObject({ status: "success", items_created: 2, error_count: 0 });
    expect(run.finished_at).not.toBeNull();

    const log = db
      .prepare("SELECT * FROM source_run_logs WHERE ingestion_run_id = ?")
      .get(result.runId) as { source_key: string; status: string; items_fetched: number };
    expect(log).toMatchObject({ source_key: source.key, status: "success", items_fetched: 2 });

    const refreshed = db.prepare("SELECT * FROM sources WHERE id = ?").get(source.id) as Source;
    expect(refreshed.last_success_at).not.toBeNull();
    expect(refreshed.last_error).toBeNull();
  });

  it("is idempotent across repeated runs", async () => {
    insertSource({ key: "test-feed" });
    stubRss();

    const first = await runIngestion(db, { triggeredBy: "test", force: true });
    expect(first.created).toBe(2);
    expect(itemCount()).toBe(2);

    const second = await runIngestion(db, { triggeredBy: "test", force: true });
    expect(second.status).toBe("success");
    expect(second.created).toBe(0);
    expect(second.updated).toBe(0);
    expect(second.skipped).toBe(2);
    expect(itemCount()).toBe(2);
  });

  it("isolates a failing source from the sources that succeed", async () => {
    insertSource({ key: "good-feed", feedUrl: "https://good.example/feed.xml", priority: 1 });
    insertSource({ key: "bad-feed", feedUrl: "https://bad.example/feed.xml?token=secret", priority: 2 });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("bad.example")) {
          return new Response("upstream unavailable", { status: 503 });
        }
        return new Response(fixture("rss.xml"), { status: 200 });
      }),
    );

    const result = await runIngestion(db, { triggeredBy: "test", force: true });

    expect(result.status).toBe("partial");
    expect(result.created).toBe(2);
    expect(result.errors).toBeGreaterThan(0);
    expect(itemCount()).toBe(2);
    expect(result.sources.map((log) => `${log.source_key}:${log.status}`)).toEqual([
      "good-feed:success",
      "bad-feed:failed",
    ]);

    const bad = db.prepare("SELECT * FROM sources WHERE key = 'bad-feed'").get() as Source;
    expect(bad.last_success_at).toBeNull();
    expect(bad.last_error).toBeTruthy();
    expect(bad.last_error).not.toContain("secret");
  });

  it("dedupes the same story across sources by canonical URL", async () => {
    insertSource({ key: "primary-feed", priority: 1 });
    insertSource({ key: "dupe-feed", feedUrl: "https://dupe.example/feed.xml", priority: 2 });
    stubRss();

    const result = await runIngestion(db, { triggeredBy: "test", force: true });

    expect(result.status).toBe("success");
    expect(result.created).toBe(2);
    expect(result.skipped).toBe(2);
    expect(itemCount()).toBe(2);

    const row = db
      .prepare("SELECT metadata FROM items WHERE canonical_url = ?")
      .get("https://example.com/posts/model") as { metadata: string };
    const metadata = JSON.parse(row.metadata) as {
      relatedSources?: { sourceKey: string }[];
    };
    expect(metadata.relatedSources?.map((ref) => ref.sourceKey)).toEqual(["dupe-feed"]);
  });

  it("skips sources that are still inside their poll interval unless forced", async () => {
    insertSource({ key: "fresh-feed", lastSuccessAt: new Date().toISOString() });
    const fetchMock = stubRss();

    const skippedRun = await runIngestion(db, { triggeredBy: "test" });
    expect(skippedRun.status).toBe("success");
    expect(skippedRun.created).toBe(0);
    expect(skippedRun.sources[0]?.status).toBe("skipped");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(itemCount()).toBe(0);

    const forcedRun = await runIngestion(db, { triggeredBy: "test", force: true });
    expect(forcedRun.created).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not fetch disabled sources", async () => {
    insertSource({ key: "disabled-feed", enabled: false });
    const fetchMock = stubRss();

    const result = await runIngestion(db, { triggeredBy: "test", force: true });
    expect(result.status).toBe("success");
    expect(result.created).toBe(0);
    expect(result.message).toMatch(/no enabled sources/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports an unknown API source as a failure without failing the run", async () => {
    insertSource({ key: "mystery-api", sourceType: "api", feedUrl: null });
    const fetchMock = stubRss();

    const result = await runIngestion(db, { triggeredBy: "test", force: true });
    expect(result.status).toBe("failed");
    expect(result.errors).toBe(1);
    expect(result.sources[0]?.error_message).toMatch(/no adapter/i);
    expect(fetchMock).not.toHaveBeenCalled();

    const source = db.prepare("SELECT last_error FROM sources WHERE key = 'mystery-api'").get() as {
      last_error: string;
    };
    expect(source.last_error).toMatch(/no adapter/i);
  });

  it("returns a locked result while another run holds the lock", async () => {
    insertSource({ key: "test-feed" });
    const fetchMock = stubRss();
    const runsBefore = (db.prepare("SELECT COUNT(*) AS n FROM ingestion_runs").get() as { n: number }).n;
    db.prepare("INSERT INTO locks (key, owner, locked_until) VALUES (?, ?, ?)").run(
      "ingestion",
      "other-owner",
      new Date(Date.now() + 5 * 60_000).toISOString(),
    );

    const result = await runIngestion(db, { triggeredBy: "test", force: true });
    expect(result.locked).toBe(true);
    expect(result.status).toBe("locked");
    expect(result.runId).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    const runsAfter = (db.prepare("SELECT COUNT(*) AS n FROM ingestion_runs").get() as { n: number }).n;
    expect(runsAfter).toBe(runsBefore);
  });

  it("recovers a stale lock and releases its own lock afterwards", async () => {
    insertSource({ key: "test-feed" });
    stubRss();
    db.prepare("INSERT INTO locks (key, owner, locked_until) VALUES (?, ?, ?)").run(
      "ingestion",
      "stale-owner",
      new Date(Date.now() - 60_000).toISOString(),
    );

    const result = await runIngestion(db, { triggeredBy: "test", force: true });
    expect(result.locked).toBe(false);
    expect(result.created).toBe(2);
    const locks = (db.prepare("SELECT COUNT(*) AS n FROM locks").get() as { n: number }).n;
    expect(locks).toBe(0);
  });
});

describe("sanitizeError", () => {
  it("redacts credentials and token query parameters", () => {
    const message = decodeURIComponent(
      sanitizeError(
        new Error("Request failed for https://user:pass@api.example.com/x?api_key=secret&ok=1"),
      ),
    );
    expect(message).toContain("api.example.com");
    expect(message).toContain("[redacted]");
    expect(message).not.toContain("secret");
    expect(message).not.toContain("user:pass");
  });
});

describe("upsertItem", () => {
  it("updates an existing source item in place", async () => {
    const source = insertSource({ key: "test-feed" });
    const item = {
      sourceKey: source.key,
      externalId: "post-1",
      canonicalUrl: "https://example.com/posts/model",
      originalUrl: "https://example.com/posts/model",
      title: "First title",
      summary: "First summary for the item.",
      contentType: "models" as const,
      publishedAt: "2026-12-10T12:00:00.000Z",
    };

    const created = upsertItem(db, source, item);
    expect(created.status).toBe("created");
    const updated = upsertItem(db, source, {
      ...item,
      title: "Revised title",
      summary: "A revised summary for the item.",
    });
    expect(updated).toEqual({ status: "updated", itemId: created.itemId });
    expect(itemCount()).toBe(1);

    const row = db.prepare("SELECT title, summary FROM items WHERE id = ?").get(created.itemId) as {
      title: string;
      summary: string;
    };
    expect(row).toEqual({ title: "Revised title", summary: "A revised summary for the item." });
  });
});
