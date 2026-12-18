import crypto from "node:crypto";
import type { DB } from "@/lib/db";
import { scoreItem } from "@/lib/ranking";
import { topicName } from "@/lib/taxonomy";
import { nowIso } from "@/lib/utils";
import type {
  IngestionRun,
  NormalizedItem,
  Source,
  SourceRunLog,
} from "@/types";
import { sanitizeError } from "./base";
import { llmConfigured, summarizeWithLlm } from "./enrich";
import { getAdapter } from "./registry";
import { isSameStoryDate, normalizeTitle } from "./urls";

/**
 * Search is evaluated directly against `items` with a portable tokenised LIKE
 * query, so there is no separate index to keep in sync. This hook remains so
 * ingestion code has one place to call if a deployment adds FTS/tsvector.
 */
export function refreshItemSearch(db: DB, itemId: string): void {
  void db;
  void itemId;
}

export function assignTopics(db: DB, itemId: string, slugs: string[]): void {
  db.prepare("DELETE FROM item_topics WHERE item_id = ?").run(itemId);
  const insert = db.prepare(
    "INSERT OR IGNORE INTO item_topics (item_id, topic_id) SELECT ?, id FROM topics WHERE slug = ?",
  );
  for (const slug of slugs.slice(0, 4)) insert.run(itemId, slug);
}

function findNearDuplicate(db: DB, item: NormalizedItem, publishedAt: string): string | null {
  const normalized = normalizeTitle(item.title);
  if (normalized.length < 25) return null;
  const candidates = db
    .prepare(
      `SELECT id, title, published_at FROM items
       WHERE content_type = ? AND published_at BETWEEN ? AND ? LIMIT 200`,
    )
    .all(
      item.contentType,
      new Date(new Date(publishedAt).getTime() - 48 * 3_600_000).toISOString(),
      new Date(new Date(publishedAt).getTime() + 48 * 3_600_000).toISOString(),
    ) as { id: string; title: string; published_at: string }[];
  for (const candidate of candidates) {
    if (normalizeTitle(candidate.title) === normalized && isSameStoryDate(candidate.published_at, publishedAt, 48)) {
      return candidate.id;
    }
  }
  return null;
}

export interface UpsertResult {
  status: "created" | "updated" | "skipped";
  itemId?: string;
}

export function upsertItem(db: DB, source: Source, item: NormalizedItem): UpsertResult {
  return db.transaction((): UpsertResult => {
    const publishedAt = new Date(item.publishedAt).toISOString();
    const metadata = { ...(item.metadata ?? {}) };

    let existing = db
      .prepare("SELECT id FROM items WHERE source_id = ? AND external_id = ?")
      .get(source.id, item.externalId) as { id: string } | undefined;
    if (!existing) {
      existing = db
        .prepare("SELECT id FROM items WHERE canonical_url = ?")
        .get(item.canonicalUrl) as { id: string } | undefined;
    }

    if (existing) {
      const row = db
        .prepare("SELECT id, source_id, metadata, title, summary FROM items WHERE id = ?")
        .get(existing.id) as { id: string; source_id: string | null; metadata: string; title: string; summary: string };
      let changed = false;

      if (row.source_id !== source.id) {
        // Cross-source duplicate: keep one primary item and retain the reference.
        const prior = JSON.parse(row.metadata || "{}") as Record<string, unknown>;
        const refs = Array.isArray(prior.relatedSources) ? (prior.relatedSources as unknown[]) : [];
        refs.push({ sourceKey: source.key, url: item.originalUrl, seenAt: nowIso() });
        db.prepare("UPDATE items SET metadata = ?, updated_at = ? WHERE id = ?").run(
          JSON.stringify({ ...prior, relatedSources: refs.slice(-8) }),
          nowIso(),
          row.id,
        );
        return { status: "skipped", itemId: row.id };
      }

      const nextScore = scoreItem({
        publishedAt,
        contentType: item.contentType,
        sourcePriority: source.priority,
        summary: item.summary,
        metadata,
        relevanceHint: item.relevanceHint,
      });

      if (row.title !== item.title || row.summary !== item.summary) changed = true;
      db.prepare(
        `UPDATE items SET
           canonical_url = ?, original_url = ?, title = ?, summary = ?, content_excerpt = ?,
           content_type = ?, author = ?, organization = ?, image_url = ?, published_at = ?,
           updated_at = ?, relevance_score = ?, summary_status = ?, metadata = ?
         WHERE id = ?`,
      ).run(
        item.canonicalUrl,
        item.originalUrl,
        item.title,
        item.summary,
        item.contentExcerpt ?? null,
        item.contentType,
        item.author ?? null,
        item.organization ?? null,
        item.imageUrl ?? null,
        publishedAt,
        nowIso(),
        nextScore,
        item.summaryStatus ?? "source",
        JSON.stringify(metadata),
        row.id,
      );
      if (item.topicSlugs?.length) assignTopics(db, row.id, item.topicSlugs);
      refreshItemSearch(db, row.id);
      return { status: changed ? "updated" : "skipped", itemId: row.id };
    }

    const duplicate = findNearDuplicate(db, item, publishedAt);
    if (duplicate) return { status: "skipped", itemId: duplicate };

    const id = crypto.randomUUID();
    const score = scoreItem({
      publishedAt,
      contentType: item.contentType,
      sourcePriority: source.priority,
      summary: item.summary,
      metadata,
      relevanceHint: item.relevanceHint,
    });

    db.prepare(
      `INSERT INTO items (
        id, source_id, external_id, canonical_url, original_url, title, summary,
        content_excerpt, content_type, author, organization, image_url, published_at,
        first_seen_at, updated_at, relevance_score, summary_status, metadata
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      source.id,
      item.externalId,
      item.canonicalUrl,
      item.originalUrl,
      item.title,
      item.summary,
      item.contentExcerpt ?? null,
      item.contentType,
      item.author ?? null,
      item.organization ?? null,
      item.imageUrl ?? null,
      publishedAt,
      nowIso(),
      nowIso(),
      score,
      item.summaryStatus ?? "source",
      JSON.stringify(metadata),
    );
    if (item.topicSlugs?.length) assignTopics(db, id, item.topicSlugs);
    refreshItemSearch(db, id);
    return { status: "created", itemId: id };
  })();
}

export interface RunResult {
  runId: string | null;
  locked: boolean;
  status: IngestionRun["status"] | "locked";
  created: number;
  updated: number;
  skipped: number;
  errors: number;
  sources: SourceRunLog[];
  message?: string;
}

function acquireLock(db: DB, owner: string): boolean {
  const now = Date.now();
  const until = new Date(now + 10 * 60_000).toISOString();
  return db
    .transaction(() => {
      const existing = db.prepare("SELECT key, locked_until FROM locks WHERE key = 'ingestion'").get() as
        | { key: string; locked_until: string }
        | undefined;
      if (!existing) {
        db.prepare("INSERT INTO locks (key, owner, locked_until) VALUES ('ingestion', ?, ?)").run(owner, until);
        return true;
      }
      if (new Date(existing.locked_until).getTime() < now) {
        db.prepare("UPDATE locks SET owner = ?, locked_until = ? WHERE key = 'ingestion'").run(owner, until);
        return true;
      }
      return false;
    })
    .immediate();
}

function releaseLock(db: DB, owner: string): void {
  db.prepare("DELETE FROM locks WHERE key = 'ingestion' AND owner = ?").run(owner);
}

export interface RunOptions {
  triggeredBy: string;
  force?: boolean;
  limitPerSource?: number;
}

/**
 * Fetch every enabled source independently, normalize, dedupe, enrich, and
 * upsert. One source failing never rolls back the others.
 */
export async function runIngestion(db: DB, options: RunOptions): Promise<RunResult> {
  const owner = crypto.randomUUID();
  if (!acquireLock(db, owner)) {
    return {
      runId: null,
      locked: true,
      status: "locked",
      created: 0,
      updated: 0,
      skipped: 0,
      errors: 0,
      sources: [],
      message: "Another ingestion run is already in progress.",
    };
  }

  const runId = crypto.randomUUID();
  const startedAt = nowIso();
  const limit = options.limitPerSource ?? Number(process.env.INGESTION_BATCH_SIZE || 40);
  db.prepare(
    "INSERT INTO ingestion_runs (id, started_at, status, triggered_by) VALUES (?, ?, 'running', ?)",
  ).run(runId, startedAt, options.triggeredBy);

  const logs: SourceRunLog[] = [];
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let errors = 0;
  let succeededSources = 0;

  try {
    const sources = db
      .prepare("SELECT * FROM sources WHERE is_enabled = 1 ORDER BY priority ASC, name ASC")
      .all() as Source[];

    for (const source of sources) {
      const logId = crypto.randomUUID();
      const sourceStarted = nowIso();
      const shouldSkip =
        !options.force &&
        source.last_success_at &&
        Date.now() - new Date(source.last_success_at).getTime() < source.poll_interval_minutes * 60_000;

      if (shouldSkip) {
        const log: SourceRunLog = {
          id: logId,
          ingestion_run_id: runId,
          source_id: source.id,
          source_key: source.key,
          status: "skipped",
          items_fetched: 0,
          items_created: 0,
          items_updated: 0,
          error_message: null,
          started_at: sourceStarted,
          finished_at: nowIso(),
        };
        logs.push(log);
        continue;
      }

      const adapter = getAdapter(source);
      if (!adapter) {
        const message = `No adapter registered for source "${source.key}"`;
        errors += 1;
        db.prepare("UPDATE sources SET last_attempted_at = ?, last_error = ?, updated_at = ? WHERE id = ?").run(
          sourceStarted,
          message,
          nowIso(),
          source.id,
        );
        const log: SourceRunLog = {
          id: logId,
          ingestion_run_id: runId,
          source_id: source.id,
          source_key: source.key,
          status: "failed",
          items_fetched: 0,
          items_created: 0,
          items_updated: 0,
          error_message: message,
          started_at: sourceStarted,
          finished_at: nowIso(),
        };
        logs.push(log);
        db.prepare(
          `INSERT INTO source_run_logs (id, ingestion_run_id, source_id, source_key, status, items_fetched, items_created, items_updated, error_message, started_at, finished_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(log.id, runId, source.id, source.key, log.status, 0, 0, 0, message, sourceStarted, nowIso());
        continue;
      }

      let items: NormalizedItem[] = [];
      let sourceError: string | null = null;
      try {
        items = await adapter.fetchItems({ source, limit });
      } catch (error) {
        sourceError = sanitizeError(error);
      }

      let sourceCreated = 0;
      let sourceUpdated = 0;

      if (!sourceError) {
        for (const item of items) {
          try {
            const result = upsertItem(db, source, item);
            if (result.status === "created") {
              sourceCreated += 1;
              created += 1;
              if (result.itemId && llmConfigured()) {
                // Bounded, optional enrichment for brand-new items only.
                const llm = await summarizeWithLlm(
                  item.title,
                  item.contentExcerpt || item.summary,
                  item.contentType,
                );
                if (llm) {
                  db.prepare(
                    "UPDATE items SET summary = ?, summary_status = 'llm', summary_model = ? WHERE id = ?",
                  ).run(llm.summary, `${llm.provider}/${llm.model}`, result.itemId);
                  refreshItemSearch(db, result.itemId);
                }
              }
            } else if (result.status === "updated") {
              sourceUpdated += 1;
              updated += 1;
            } else {
              skipped += 1;
            }
          } catch (error) {
            errors += 1;
            if (!sourceError) sourceError = sanitizeError(error);
          }
        }
      }

      const finished = nowIso();
      if (sourceError) {
        errors += 1;
        db.prepare(
          "UPDATE sources SET last_attempted_at = ?, last_error = ?, updated_at = ? WHERE id = ?",
        ).run(sourceStarted, sourceError.slice(0, 500), finished, source.id);
      } else {
        succeededSources += 1;
        db.prepare(
          "UPDATE sources SET last_attempted_at = ?, last_success_at = ?, last_error = NULL, updated_at = ? WHERE id = ?",
        ).run(sourceStarted, finished, finished, source.id);
      }

      const status: SourceRunLog["status"] = sourceError
        ? sourceCreated + sourceUpdated > 0
          ? "partial"
          : "failed"
        : "success";
      const log: SourceRunLog = {
        id: logId,
        ingestion_run_id: runId,
        source_id: source.id,
        source_key: source.key,
        status,
        items_fetched: items.length,
        items_created: sourceCreated,
        items_updated: sourceUpdated,
        error_message: sourceError?.slice(0, 500) ?? null,
        started_at: sourceStarted,
        finished_at: finished,
      };
      logs.push(log);
      db.prepare(
        `INSERT INTO source_run_logs (id, ingestion_run_id, source_id, source_key, status, items_fetched, items_created, items_updated, error_message, started_at, finished_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        log.id,
        runId,
        source.id,
        source.key,
        log.status,
        log.items_fetched,
        log.items_created,
        log.items_updated,
        log.error_message,
        log.started_at,
        log.finished_at,
      );
    }

    const finalStatus: IngestionRun["status"] =
      errors === 0 ? "success" : succeededSources > 0 ? "partial" : "failed";
    const errorSummary = logs
      .filter((log) => log.error_message)
      .map((log) => `${log.source_key}: ${log.error_message}`)
      .join("\n")
      .slice(0, 2000);
    db.prepare(
      `UPDATE ingestion_runs SET finished_at = ?, status = ?, items_created = ?, items_updated = ?, items_skipped = ?, error_count = ?, error_summary = ? WHERE id = ?`,
    ).run(nowIso(), finalStatus, created, updated, skipped, errors, errorSummary || null, runId);

    return {
      runId,
      locked: false,
      status: finalStatus,
      created,
      updated,
      skipped,
      errors,
      sources: logs,
      message:
        sources.length === 0
          ? "No enabled sources. Add or enable a source first."
          : undefined,
    };
  } catch (error) {
    const message = sanitizeError(error);
    db.prepare(
      "UPDATE ingestion_runs SET finished_at = ?, status = 'failed', error_count = ?, error_summary = ? WHERE id = ?",
    ).run(nowIso(), errors + 1, message, runId);
    return {
      runId,
      locked: false,
      status: "failed",
      created,
      updated,
      skipped,
      errors: errors + 1,
      sources: logs,
      message,
    };
  } finally {
    releaseLock(db, owner);
  }
}

export function latestRun(db: DB): IngestionRun | undefined {
  return db.prepare("SELECT * FROM ingestion_runs ORDER BY started_at DESC LIMIT 1").get() as
    | IngestionRun
    | undefined;
}

export function topicsForItem(db: DB, itemId: string): { slug: string; name: string }[] {
  return db
    .prepare(
      `SELECT t.slug, t.name FROM item_topics it JOIN topics t ON t.id = it.topic_id WHERE it.item_id = ? ORDER BY t.name`,
    )
    .all(itemId) as { slug: string; name: string }[];
}

export function topicLabel(slug: string): string {
  return topicName(slug);
}
