import type { DB } from "@/lib/db";
import { CONTENT_TYPES, type ContentType, type FeedFilters, type FeedItem, type FeedResult, type UserPreferences } from "@/types";

export const DEFAULT_FILTERS: FeedFilters = {
  types: [],
  sourceKeys: [],
  topicSlugs: [],
  dateRange: "all",
  readState: "all",
  query: "",
  bookmarkedOnly: false,
  minRelevance: 0,
  sort: "latest",
  page: 1,
  pageSize: 20,
};

type SearchParamsLike = URLSearchParams | Record<string, string | string[] | undefined>;

function rawValue(params: SearchParamsLike, key: string): string {
  if (params instanceof URLSearchParams) return params.get(key) ?? "";
  const value = params[key];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function list(params: SearchParamsLike, key: string): string[] {
  return rawValue(params, key)
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function parseFeedFilters(params: SearchParamsLike, defaults?: Partial<FeedFilters>): FeedFilters {
  const types = list(params, "type").filter((type): type is ContentType =>
    (CONTENT_TYPES as readonly string[]).includes(type),
  );
  const sortRaw = rawValue(params, "sort");
  const dateRaw = rawValue(params, "date");
  const readRaw = rawValue(params, "read");
  const page = Math.max(1, Number.parseInt(rawValue(params, "page") || "1", 10) || 1);
  const pageSize = Math.min(50, Math.max(5, Number.parseInt(rawValue(params, "pageSize") || String(defaults?.pageSize ?? 20), 10) || 20));
  const minScore = Math.max(0, Math.min(100, Number.parseFloat(rawValue(params, "minScore") || "0") || 0));

  return {
    ...DEFAULT_FILTERS,
    ...defaults,
    types,
    sourceKeys: list(params, "source"),
    topicSlugs: list(params, "topic"),
    dateRange: (["today", "7d", "30d", "all", "custom"] as const).includes(dateRaw as FeedFilters["dateRange"])
      ? (dateRaw as FeedFilters["dateRange"])
      : "all",
    from: rawValue(params, "from") || undefined,
    to: rawValue(params, "to") || undefined,
    readState: (["all", "read", "unread"] as const).includes(readRaw as FeedFilters["readState"])
      ? (readRaw as FeedFilters["readState"])
      : "all",
    query: rawValue(params, "q").slice(0, 120).trim(),
    bookmarkedOnly: rawValue(params, "bookmarked") === "1",
    minRelevance: minScore,
    sort: sortRaw === "top" ? "top" : sortRaw === "latest" ? "latest" : defaults?.sort ?? "latest",
    page,
    pageSize,
  };
}

export function filtersToQuery(filters: FeedFilters): string {
  const params = new URLSearchParams();
  if (filters.types.length) params.set("type", filters.types.join(","));
  if (filters.sourceKeys.length) params.set("source", filters.sourceKeys.join(","));
  if (filters.topicSlugs.length) params.set("topic", filters.topicSlugs.join(","));
  if (filters.dateRange !== "all") params.set("date", filters.dateRange);
  if (filters.dateRange === "custom") {
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
  }
  if (filters.readState !== "all") params.set("read", filters.readState);
  if (filters.query) params.set("q", filters.query);
  if (filters.bookmarkedOnly) params.set("bookmarked", "1");
  if (filters.minRelevance > 0) params.set("minScore", String(filters.minRelevance));
  if (filters.sort !== "latest") params.set("sort", filters.sort);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params.toString();
}

export function searchTerms(raw: string): string[] {
  return raw
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && token.length <= 40)
    .slice(0, 8);
}

/** Retained for callers that want a compact label of the parsed query. */
export function ftsQuery(raw: string): string | null {
  const tokens = searchTerms(raw);
  return tokens.length ? tokens.join(" AND ") : null;
}

function dateBounds(filters: FeedFilters): { from?: string; to?: string } {
  const now = new Date();
  if (filters.dateRange === "today") {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return { from: start.toISOString() };
  }
  if (filters.dateRange === "7d" || filters.dateRange === "30d") {
    const days = filters.dateRange === "7d" ? 7 : 30;
    return { from: new Date(now.getTime() - days * 86_400_000).toISOString() };
  }
  if (filters.dateRange === "custom") {
    return {
      from: filters.from ? new Date(filters.from).toISOString() : undefined,
      to: filters.to ? new Date(`${filters.to}T23:59:59.999Z`).toISOString() : undefined,
    };
  }
  return {};
}

interface FilterSql {
  where: string;
  params: unknown[];
}

function buildWhere(filters: FeedFilters, userId: string, prefs: UserPreferences): FilterSql {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filters.types.length) {
    clauses.push(`i.content_type IN (${filters.types.map(() => "?").join(",")})`);
    params.push(...filters.types);
  }
  if (filters.sourceKeys.length) {
    clauses.push(`s.key IN (${filters.sourceKeys.map(() => "?").join(",")})`);
    params.push(...filters.sourceKeys);
  }
  if (filters.topicSlugs.length) {
    clauses.push(
      `EXISTS (SELECT 1 FROM item_topics it JOIN topics t ON t.id = it.topic_id
               WHERE it.item_id = i.id AND t.slug IN (${filters.topicSlugs.map(() => "?").join(",")}))`,
    );
    params.push(...filters.topicSlugs);
  }
  const bounds = dateBounds(filters);
  if (bounds.from) {
    clauses.push("i.published_at >= ?");
    params.push(bounds.from);
  }
  if (bounds.to) {
    clauses.push("i.published_at <= ?");
    params.push(bounds.to);
  }
  if (filters.readState === "unread") clauses.push("COALESCE(uis.is_read, 0) = 0");
  if (filters.readState === "read") clauses.push("uis.is_read = 1");
  if (filters.bookmarkedOnly) clauses.push("uis.is_bookmarked = 1");
  if (filters.minRelevance > 0) {
    clauses.push("i.relevance_score >= ?");
    params.push(filters.minRelevance);
  }
  const terms = searchTerms(filters.query);
  if (terms.length) {
    // Portable, indexed-friendly search: every term must appear in the item's
    // title, summary, author, organization, source, or topics. The production
    // Postgres path can swap this for tsvector without changing the contract.
    const termSql = `(i.title LIKE ? OR i.summary LIKE ? OR COALESCE(i.author,'') LIKE ?
      OR COALESCE(i.organization,'') LIKE ? OR COALESCE(s.name,'') LIKE ?
      OR EXISTS (SELECT 1 FROM item_topics sit JOIN topics st ON st.id = sit.topic_id
                 WHERE sit.item_id = i.id AND st.name LIKE ?))`;
    clauses.push(terms.map(() => termSql).join(" AND "));
    for (const term of terms) {
      const like = `%${term}%`;
      params.push(like, like, like, like, like, like);
    }
  }
  if (prefs.hide_muted) {
    if (prefs.muted_topic_ids.length) {
      clauses.push(
        `NOT EXISTS (SELECT 1 FROM item_topics mit WHERE mit.item_id = i.id AND mit.topic_id IN (${prefs.muted_topic_ids.map(() => "?").join(",")}))`,
      );
      params.push(...prefs.muted_topic_ids);
    }
    if (prefs.muted_source_ids.length) {
      clauses.push(`(i.source_id IS NULL OR i.source_id NOT IN (${prefs.muted_source_ids.map(() => "?").join(",")}))`);
      params.push(...prefs.muted_source_ids);
    }
  }

  // Bookmarked/unread filters need the per-user join, which is always present.
  void userId;
  return { where: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "", params };
}

function personalizedBoost(prefs: UserPreferences): { sql: string; params: unknown[] } {
  if (prefs.preferred_content_types.length === 0 && prefs.preferred_topic_ids.length === 0) {
    return { sql: "0", params: [] };
  }
  const parts: string[] = [];
  const params: unknown[] = [];
  if (prefs.preferred_content_types.length) {
    parts.push(`CASE WHEN i.content_type IN (${prefs.preferred_content_types.map(() => "?").join(",")}) THEN 6 ELSE 0 END`);
    params.push(...prefs.preferred_content_types);
  }
  if (prefs.preferred_topic_ids.length) {
    parts.push(
      `CASE WHEN EXISTS (SELECT 1 FROM item_topics pit WHERE pit.item_id = i.id AND pit.topic_id IN (${prefs.preferred_topic_ids.map(() => "?").join(",")})) THEN 5 ELSE 0 END`,
    );
    params.push(...prefs.preferred_topic_ids);
  }
  return { sql: parts.join(" + "), params };
}

function rowsToItems(rows: Record<string, unknown>[], db: DB): FeedItem[] {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id as string);
  const topicRows = db
    .prepare(
      `SELECT it.item_id, t.id, t.slug, t.name, t.description
       FROM item_topics it JOIN topics t ON t.id = it.topic_id
       WHERE it.item_id IN (${ids.map(() => "?").join(",")})
       ORDER BY t.name`,
    )
    .all(...ids) as { item_id: string; id: string; slug: string; name: string; description: string | null }[];
  const topicMap = new Map<string, FeedItem["topics"]>();
  for (const topic of topicRows) {
    const list = topicMap.get(topic.item_id) ?? [];
    list.push({ id: topic.id, slug: topic.slug, name: topic.name, description: topic.description });
    topicMap.set(topic.item_id, list);
  }

  return rows.map((row) => {
    let metadata: Record<string, unknown> = {};
    try {
      metadata = JSON.parse((row.metadata as string) || "{}") as Record<string, unknown>;
    } catch {
      metadata = {};
    }
    return {
      id: row.id as string,
      source_id: (row.source_id as string | null) ?? null,
      source_key: (row.source_key as string | null) ?? null,
      source_name: (row.source_name as string | null) ?? null,
      external_id: (row.external_id as string | null) ?? null,
      canonical_url: row.canonical_url as string,
      original_url: row.original_url as string,
      title: row.title as string,
      summary: row.summary as string,
      content_excerpt: (row.content_excerpt as string | null) ?? null,
      content_type: row.content_type as ContentType,
      author: (row.author as string | null) ?? null,
      organization: (row.organization as string | null) ?? null,
      image_url: (row.image_url as string | null) ?? null,
      published_at: row.published_at as string,
      first_seen_at: row.first_seen_at as string,
      relevance_score: Number(row.relevance_score ?? 0),
      summary_status: (row.summary_status as FeedItem["summary_status"]) ?? "source",
      summary_model: (row.summary_model as string | null) ?? null,
      metadata,
      is_read: Number(row.is_read ?? 0),
      is_bookmarked: Number(row.is_bookmarked ?? 0),
      topics: topicMap.get(row.id as string) ?? [],
    };
  });
}

export function getPreferences(db: DB, userId: string): UserPreferences {
  const row = db.prepare("SELECT * FROM user_preferences WHERE user_id = ?").get(userId) as
    | {
        preferred_content_types: string;
        preferred_topic_ids: string;
        muted_topic_ids: string;
        muted_source_ids: string;
        default_sort: string;
        hide_muted: number;
      }
    | undefined;

  const parse = (value: string | undefined): string[] => {
    try {
      const parsed = JSON.parse(value ?? "[]");
      return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
    } catch {
      return [];
    }
  };

  return {
    preferred_content_types: parse(row?.preferred_content_types).filter((type): type is ContentType =>
      (CONTENT_TYPES as readonly string[]).includes(type),
    ),
    preferred_topic_ids: parse(row?.preferred_topic_ids),
    muted_topic_ids: parse(row?.muted_topic_ids),
    muted_source_ids: parse(row?.muted_source_ids),
    default_sort: row?.default_sort === "top" ? "top" : "latest",
    hide_muted: row?.hide_muted === 1,
  };
}

export function getFeed(db: DB, userId: string, filters: FeedFilters): FeedResult {
  const prefs = getPreferences(db, userId);
  const { where, params } = buildWhere(filters, userId, prefs);
  const boost = personalizedBoost(prefs);
  const join = `FROM items i
    LEFT JOIN sources s ON s.id = i.source_id
    LEFT JOIN user_item_state uis ON uis.item_id = i.id AND uis.user_id = ?`;
  const baseParams = [userId, ...params];

  const countRow = db
    .prepare(`SELECT COUNT(*) AS total ${join} ${where}`)
    .get(...baseParams) as { total: number };
  const total = countRow.total;

  const orderBy = filters.sort === "top"
    ? `ORDER BY (i.relevance_score + ${boost.sql}) DESC, i.published_at DESC, i.id DESC`
    : "ORDER BY i.published_at DESC, i.id DESC";
  // Boost placeholders only exist in the ORDER BY when sorting by signal.
  const orderParams = filters.sort === "top" ? boost.params : [];

  const rows = db
    .prepare(
      `SELECT i.*, s.key AS source_key, s.name AS source_name,
              COALESCE(uis.is_read, 0) AS is_read, COALESCE(uis.is_bookmarked, 0) AS is_bookmarked
       ${join} ${where} ${orderBy} LIMIT ? OFFSET ?`,
    )
    .all(...baseParams, ...orderParams, filters.pageSize, (filters.page - 1) * filters.pageSize) as Record<string, unknown>[];

  const items = rowsToItems(rows, db);
  return {
    items,
    total,
    page: filters.page,
    pageSize: filters.pageSize,
    hasMore: filters.page * filters.pageSize < total,
  };
}

export function getItem(db: DB, userId: string, itemId: string): FeedItem | null {
  const rows = db
    .prepare(
      `SELECT i.*, s.key AS source_key, s.name AS source_name,
              COALESCE(uis.is_read, 0) AS is_read, COALESCE(uis.is_bookmarked, 0) AS is_bookmarked
       FROM items i
       LEFT JOIN sources s ON s.id = i.source_id
       LEFT JOIN user_item_state uis ON uis.item_id = i.id AND uis.user_id = ?
       WHERE i.id = ?`,
    )
    .all(userId, itemId) as Record<string, unknown>[];
  return rowsToItems(rows, db)[0] ?? null;
}

export function getRelatedItems(db: DB, userId: string, item: FeedItem, limit = 3): FeedItem[] {
  if (item.topics.length === 0) return [];
  const slugs = item.topics.map((topic) => topic.slug);
  const rows = db
    .prepare(
      `SELECT i.*, s.key AS source_key, s.name AS source_name,
              COALESCE(uis.is_read, 0) AS is_read, COALESCE(uis.is_bookmarked, 0) AS is_bookmarked,
              COUNT(it.topic_id) AS topic_overlap
       FROM items i
       LEFT JOIN sources s ON s.id = i.source_id
       LEFT JOIN user_item_state uis ON uis.item_id = i.id AND uis.user_id = ?
       JOIN item_topics it ON it.item_id = i.id
       JOIN topics t ON t.id = it.topic_id
       WHERE i.id != ? AND t.slug IN (${slugs.map(() => "?").join(",")})
       GROUP BY i.id
       ORDER BY topic_overlap DESC, i.published_at DESC
       LIMIT ?`,
    )
    .all(userId, item.id, ...slugs, limit) as Record<string, unknown>[];
  return rowsToItems(rows, db);
}

export function setItemState(
  db: DB,
  userId: string,
  itemId: string,
  state: { isRead?: boolean; isBookmarked?: boolean },
): { is_read: number; is_bookmarked: number } {
  return db.transaction(() => {
    const item = db.prepare("SELECT id FROM items WHERE id = ?").get(itemId);
    if (!item) throw new Error("Item not found");
    const existing = db
      .prepare("SELECT is_read, is_bookmarked FROM user_item_state WHERE user_id = ? AND item_id = ?")
      .get(userId, itemId) as { is_read: number; is_bookmarked: number } | undefined;
    const isRead = state.isRead === undefined ? existing?.is_read ?? 0 : state.isRead ? 1 : 0;
    const isBookmarked =
      state.isBookmarked === undefined ? existing?.is_bookmarked ?? 0 : state.isBookmarked ? 1 : 0;
    db.prepare(
      `INSERT INTO user_item_state (user_id, item_id, is_read, is_bookmarked, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, item_id) DO UPDATE SET
         is_read = excluded.is_read, is_bookmarked = excluded.is_bookmarked, updated_at = excluded.updated_at`,
    ).run(userId, itemId, isRead, isBookmarked, new Date().toISOString());
    return { is_read: isRead, is_bookmarked: isBookmarked };
  })();
}

export interface FeedStats {
  totalItems: number;
  unread: number;
  bookmarks: number;
  today: number;
  seedItems: number;
  enabledSources: number;
  totalSources: number;
  lastRefresh: string | null;
  totalByType: Record<ContentType, number>;
  topics: { slug: string; name: string; count: number }[];
  sources: { key: string; name: string; count: number }[];
}

export function getFeedStats(db: DB, userId: string): FeedStats {
  const total = (db.prepare("SELECT COUNT(*) AS n FROM items").get() as { n: number }).n;
  const unread = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM items i LEFT JOIN user_item_state uis
         ON uis.item_id = i.id AND uis.user_id = ? WHERE COALESCE(uis.is_read,0) = 0`,
      )
      .get(userId) as { n: number }
  ).n;
  const bookmarks = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM user_item_state WHERE user_id = ? AND is_bookmarked = 1`,
      )
      .get(userId) as { n: number }
  ).n;
  const today = (
    db
      .prepare("SELECT COUNT(*) AS n FROM items WHERE published_at >= ?")
      .get(new Date(Date.now() - 86_400_000).toISOString()) as { n: number }
  ).n;
  const seedItems = (
    db
      .prepare("SELECT COUNT(*) AS n FROM items WHERE json_extract(metadata, '$.seed') = 1")
      .get() as { n: number }
  ).n;

  const byType = db
    .prepare(
      `SELECT content_type, COUNT(*) AS n
       FROM items GROUP BY content_type`,
    )
    .all() as { content_type: ContentType; n: number }[];
  const totalByType = Object.fromEntries(CONTENT_TYPES.map((type) => [type, 0])) as Record<ContentType, number>;
  for (const row of byType) totalByType[row.content_type] = row.n;

  const topics = db
    .prepare(
      `SELECT t.slug, t.name, COUNT(it.item_id) AS count
       FROM topics t LEFT JOIN item_topics it ON it.topic_id = t.id
       GROUP BY t.id ORDER BY count DESC, t.name ASC`,
    )
    .all() as { slug: string; name: string; count: number }[];

  const sources = db
    .prepare(
      `SELECT s.key, s.name, COUNT(i.id) AS count
       FROM sources s LEFT JOIN items i ON i.source_id = s.id
       GROUP BY s.id ORDER BY count DESC, s.name ASC`,
    )
    .all() as { key: string; name: string; count: number }[];

  const enabledSources = (
    db.prepare("SELECT COUNT(*) AS n FROM sources WHERE is_enabled = 1").get() as { n: number }
  ).n;
  const totalSources = (db.prepare("SELECT COUNT(*) AS n FROM sources").get() as { n: number }).n;
  const lastRefresh = (
    db.prepare("SELECT MAX(last_success_at) AS ts FROM sources").get() as { ts: string | null }
  ).ts;

  return {
    totalItems: total,
    unread,
    bookmarks,
    today,
    seedItems,
    enabledSources,
    totalSources,
    lastRefresh,
    totalByType,
    topics,
    sources,
  };
}
