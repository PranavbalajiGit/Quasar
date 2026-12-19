import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/lib/db";
import { createTestDb } from "@/lib/db";
import {
  DEFAULT_FILTERS,
  filtersToQuery,
  getFeed,
  getFeedStats,
  getItem,
  getRelatedItems,
  getPreferences,
  parseFeedFilters,
  searchTerms,
  setItemState,
} from "@/lib/feed";
import { seedDatabase } from "@/lib/seed";
import { savePreferences } from "@/lib/user-data";
import type { FeedFilters } from "@/types";

let db: DB;
let readerId: string;
let adminId: string;
let totalItems: number;

function filters(overrides: Partial<FeedFilters> = {}): FeedFilters {
  return { ...DEFAULT_FILTERS, pageSize: 50, ...overrides };
}

function itemHaystack(item: ReturnType<typeof getFeed>["items"][number]): string {
  return [
    item.title,
    item.summary,
    item.author ?? "",
    item.organization ?? "",
    item.source_name ?? "",
    ...item.topics.map((topic) => topic.name),
  ]
    .join(" ")
    .toLowerCase();
}

beforeEach(() => {
  db = createTestDb();
  seedDatabase(db, { includeDemoUser: true });
  readerId = (
    db.prepare("SELECT id FROM users WHERE email = 'reader@quasar.local'").get() as { id: string }
  ).id;
  adminId = (
    db.prepare("SELECT id FROM users WHERE email = 'admin@quasar.local'").get() as { id: string }
  ).id;
  totalItems = (db.prepare("SELECT COUNT(*) AS n FROM items").get() as { n: number }).n;
});

afterEach(() => {
  db.close();
});

describe("parseFeedFilters", () => {
  it("parses combinable filters and clamps pagination", () => {
    const parsed = parseFeedFilters(
      new URLSearchParams(
        "type=papers,models&source=arxiv&topic=llms,agents&date=7d&read=unread&q=agents&minScore=40&sort=top&page=3&pageSize=999",
      ),
    );
    expect(parsed.types).toEqual(["papers", "models"]);
    expect(parsed.sourceKeys).toEqual(["arxiv"]);
    expect(parsed.topicSlugs).toEqual(["llms", "agents"]);
    expect(parsed.dateRange).toBe("7d");
    expect(parsed.readState).toBe("unread");
    expect(parsed.query).toBe("agents");
    expect(parsed.minRelevance).toBe(40);
    expect(parsed.sort).toBe("top");
    expect(parsed.page).toBe(3);
    expect(parsed.pageSize).toBe(50);
  });

  it("ignores unknown values and defaults to latest", () => {
    const parsed = parseFeedFilters(
      new URLSearchParams("type=aliens&date=forever&read=sometimes&sort=random&page=0"),
    );
    expect(parsed.types).toEqual([]);
    expect(parsed.dateRange).toBe("all");
    expect(parsed.readState).toBe("all");
    expect(parsed.sort).toBe("latest");
    expect(parsed.page).toBe(1);
  });

  it("round-trips through filtersToQuery", () => {
    const original = filters({
      types: ["news", "tools"],
      sourceKeys: ["openai-blog"],
      topicSlugs: ["agents"],
      dateRange: "30d",
      readState: "read",
      query: "agent tool",
      bookmarkedOnly: true,
      minRelevance: 25,
      sort: "top",
      page: 2,
    });
    const parsed = parseFeedFilters(new URLSearchParams(filtersToQuery(original)));
    expect(parsed.types).toEqual(original.types);
    expect(parsed.sourceKeys).toEqual(original.sourceKeys);
    expect(parsed.topicSlugs).toEqual(original.topicSlugs);
    expect(parsed.dateRange).toBe(original.dateRange);
    expect(parsed.readState).toBe(original.readState);
    expect(parsed.query).toBe(original.query);
    expect(parsed.bookmarkedOnly).toBe(true);
    expect(parsed.minRelevance).toBe(original.minRelevance);
    expect(parsed.sort).toBe(original.sort);
    expect(parsed.page).toBe(original.page);
  });

  it("tokenizes search safely and drops tiny tokens", () => {
    expect(searchTerms("  RAG, agents & tool-use! a  ")).toEqual(["rag", "agents", "tool", "use"]);
    expect(searchTerms("a i x")).toEqual([]);
  });
});

describe("getFeed", () => {
  it("returns the newest items first with pagination metadata", () => {
    const result = getFeed(db, readerId, filters({ pageSize: 10 }));
    expect(result.total).toBe(totalItems);
    expect(result.items).toHaveLength(10);
    expect(result.hasMore).toBe(true);
    const timestamps = result.items.map((item) => new Date(item.published_at).getTime());
    expect([...timestamps].sort((a, b) => b - a)).toEqual(timestamps);
  });

  it("paginates without overlap", () => {
    const page1 = getFeed(db, readerId, filters({ page: 1, pageSize: 10 }));
    const page2 = getFeed(db, readerId, filters({ page: 2, pageSize: 10 }));
    const ids1 = new Set(page1.items.map((item) => item.id));
    expect(page2.items.some((item) => ids1.has(item.id))).toBe(false);
    expect(page2.page).toBe(2);
    expect(page2.total).toBe(page1.total);
  });

  it("filters by content type", () => {
    const result = getFeed(db, readerId, filters({ types: ["papers"] }));
    expect(result.total).toBeGreaterThan(0);
    expect(result.items.every((item) => item.content_type === "papers")).toBe(true);
  });

  it("filters by source", () => {
    const stats = getFeedStats(db, readerId);
    const source = stats.sources.find((entry) => entry.count > 0);
    expect(source).toBeDefined();
    const result = getFeed(db, readerId, filters({ sourceKeys: [source!.key] }));
    expect(result.total).toBeGreaterThan(0);
    expect(result.items.every((item) => item.source_key === source!.key)).toBe(true);
  });

  it("filters by topic", () => {
    const stats = getFeedStats(db, readerId);
    const topic = stats.topics.find((entry) => entry.count > 0);
    expect(topic).toBeDefined();
    const result = getFeed(db, readerId, filters({ topicSlugs: [topic!.slug] }));
    expect(result.total).toBeGreaterThan(0);
    expect(result.items.every((item) => item.topics.some((entry) => entry.slug === topic!.slug))).toBe(
      true,
    );
  });

  it("filters by date and relevance", () => {
    const today = getFeed(db, readerId, filters({ dateRange: "today" }));
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    expect(today.items.every((item) => new Date(item.published_at) >= cutoff)).toBe(true);

    const relevant = getFeed(db, readerId, filters({ minRelevance: 50 }));
    expect(relevant.items.every((item) => item.relevance_score >= 50)).toBe(true);
  });

  it("searches title, summary, author, source, and topics server-side", () => {
    const result = getFeed(db, readerId, filters({ query: "benchmark", pageSize: 50 }));
    expect(result.total).toBeGreaterThan(0);
    expect(result.items.every((item) => itemHaystack(item).includes("benchmark"))).toBe(true);

    const empty = getFeed(db, readerId, filters({ query: "zzzz-no-such-token" }));
    expect(empty.total).toBe(0);
  });

  it("requires every search term to match", () => {
    const result = getFeed(db, readerId, filters({ query: "agent benchmark" }));
    for (const item of result.items) {
      const haystack = itemHaystack(item);
      expect(haystack).toContain("agent");
      expect(haystack).toContain("benchmark");
    }
  });

  it("filters read state without leaking state between users", () => {
    const item = getFeed(db, readerId, filters({ pageSize: 1 })).items[0];
    setItemState(db, readerId, item.id, { isRead: true });

    const readerRead = getFeed(db, readerId, filters({ readState: "read" }));
    const readerUnread = getFeed(db, readerId, filters({ readState: "unread" }));
    expect(readerRead.items.some((entry) => entry.id === item.id)).toBe(true);
    expect(readerUnread.items.some((entry) => entry.id === item.id)).toBe(false);

    const adminRead = getFeed(db, adminId, filters({ readState: "read" }));
    const adminUnread = getFeed(db, adminId, filters({ readState: "unread" }));
    expect(adminRead.items.some((entry) => entry.id === item.id)).toBe(false);
    expect(adminUnread.items.some((entry) => entry.id === item.id)).toBe(true);
  });

  it("filters bookmarks per user", () => {
    const item = getFeed(db, readerId, filters({ pageSize: 1 })).items[0];
    const before = getFeed(db, readerId, filters({ bookmarkedOnly: true })).total;
    setItemState(db, readerId, item.id, { isBookmarked: true });

    const saved = getFeed(db, readerId, filters({ bookmarkedOnly: true }));
    expect(saved.items.some((entry) => entry.id === item.id)).toBe(true);
    expect(saved.total).toBe(before + 1);
    const adminSaved = getFeed(db, adminId, filters({ bookmarkedOnly: true }));
    expect(adminSaved.total).toBe(0);
  });

  it("hides muted topics and sources according to preferences", () => {
    const stats = getFeedStats(db, readerId);
    const topic = stats.topics.find((entry) => entry.count > 0);
    expect(topic).toBeDefined();
    const topicRow = db.prepare("SELECT id FROM topics WHERE slug = ?").get(topic!.slug) as {
      id: string;
    };
    savePreferences(db, readerId, {
      preferred_content_types: [],
      preferred_topic_ids: [],
      muted_topic_ids: [topicRow.id],
      muted_source_ids: [],
      default_sort: "latest",
      hide_muted: true,
    });

    const result = getFeed(db, readerId, filters());
    expect(result.total).toBeLessThan(totalItems);
    expect(
      result.items.every((item) => !item.topics.some((entry) => entry.slug === topic!.slug)),
    ).toBe(true);
  });

  it("sorts top signal by relevance", () => {
    const result = getFeed(db, readerId, filters({ sort: "top", pageSize: 15 }));
    const scores = result.items.map((item) => item.relevance_score);
    const personalized = getPreferences(db, readerId);
    if (
      personalized.preferred_content_types.length === 0 &&
      personalized.preferred_topic_ids.length === 0
    ) {
      expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    }
  });
});

describe("getItem and related items", () => {
  it("returns the item with per-user state", () => {
    const item = getFeed(db, readerId, filters({ pageSize: 1 })).items[0];
    setItemState(db, readerId, item.id, { isRead: true, isBookmarked: true });
    const loaded = getItem(db, readerId, item.id);
    expect(loaded?.id).toBe(item.id);
    expect(loaded?.is_read).toBe(1);
    expect(loaded?.is_bookmarked).toBe(1);
    expect(getItem(db, readerId, "missing-id")).toBeNull();
  });

  it("returns related items sharing a topic, excluding itself", () => {
    const item =
      getFeed(db, readerId, filters({ pageSize: 50 })).items.find((entry) => entry.topics.length > 0) ??
      getFeed(db, readerId, filters({ pageSize: 1 })).items[0];
    const related = getRelatedItems(db, readerId, item, 3);
    expect(related.length).toBeLessThanOrEqual(3);
    expect(related.every((entry) => entry.id !== item.id)).toBe(true);
    expect(related.every((entry) => entry.topics.some((topic) => item.topics.some((t) => t.slug === topic.slug)))).toBe(
      true,
    );
  });
});

describe("getFeedStats", () => {
  it("reports desk-wide counts and per-user state", () => {
    const stats = getFeedStats(db, readerId);
    expect(stats.totalItems).toBe(totalItems);
    expect(stats.unread).toBeGreaterThan(0);
    expect(stats.seedItems).toBe(totalItems);
    expect(stats.totalSources).toBeGreaterThanOrEqual(7);
    expect(stats.topics.length).toBeGreaterThan(0);
    expect(stats.sources.length).toBeGreaterThanOrEqual(7);
  });
});
