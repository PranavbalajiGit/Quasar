import type { DB } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { upsertItem } from "@/lib/ingestion/run";
import { SEED_ITEMS, SEED_SOURCES } from "@/lib/seed-data";
import { TOPIC_TAXONOMY } from "@/lib/taxonomy";
import type { Source } from "@/types";
import crypto from "node:crypto";

export interface SeedSummary {
  sources: number;
  topics: number;
  itemsCreated: number;
  usersCreated: string[];
  skipped: number;
}

function seedSources(db: DB): void {
  const insert = db.prepare(
    `INSERT INTO sources (id, key, name, source_type, base_url, feed_url, is_enabled, poll_interval_minutes, priority)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       name = excluded.name,
       source_type = excluded.source_type,
       base_url = excluded.base_url,
       feed_url = excluded.feed_url,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
  );
  for (const source of SEED_SOURCES) {
    insert.run(
      crypto.randomUUID(),
      source.key,
      source.name,
      source.sourceType,
      source.baseUrl,
      source.feedUrl,
      source.pollIntervalMinutes,
      source.priority,
    );
  }
}

function seedTopics(db: DB): void {
  const insert = db.prepare(
    `INSERT INTO topics (id, slug, name, description) VALUES (?, ?, ?, ?)
     ON CONFLICT(slug) DO UPDATE SET name = excluded.name, description = excluded.description`,
  );
  for (const topic of TOPIC_TAXONOMY) {
    insert.run(crypto.randomUUID(), topic.slug, topic.name, topic.description);
  }
}

function createUser(
  db: DB,
  email: string,
  displayName: string,
  password: string,
  role: "admin" | "user",
): string | null {
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email) as { id: string } | undefined;
  if (existing) return null;
  const id = crypto.randomUUID();
  db.transaction(() => {
    db.prepare(
      "INSERT INTO users (id, email, display_name, password_hash, role) VALUES (?, ?, ?, ?, ?)",
    ).run(id, email, displayName, hashPassword(password), role);
    db.prepare("INSERT INTO user_preferences (user_id, default_sort) VALUES (?, 'latest')").run(id);
  })();
  return id;
}

export function seedDatabase(db: DB, options?: { includeDemoUser?: boolean }): SeedSummary {
  const includeDemoUser = options?.includeDemoUser ?? process.env.APP_ENV !== "production";
  const usersCreated: string[] = [];

  seedSources(db);
  seedTopics(db);

  const adminEmail = (process.env.INITIAL_ADMIN_EMAIL || "admin@quasar.local").trim().toLowerCase();
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD || "quasar-admin";
  if (process.env.APP_ENV === "production" && !process.env.INITIAL_ADMIN_PASSWORD) {
    throw new Error("Set INITIAL_ADMIN_PASSWORD before seeding a production database.");
  }
  const hasAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  if (!hasAdmin) {
    const id = createUser(
      db,
      adminEmail,
      process.env.INITIAL_ADMIN_NAME || "Quasar Admin",
      adminPassword,
      "admin",
    );
    if (id) usersCreated.push(adminEmail);
  }

  let demoUserId: string | null = null;
  if (includeDemoUser) {
    demoUserId = createUser(db, "reader@quasar.local", "Demo Reader", "quasar-reader", "user");
    if (demoUserId) {
      usersCreated.push("reader@quasar.local");
      db.prepare(
        `UPDATE user_preferences SET
           preferred_content_types = ?, preferred_topic_ids = ?, default_sort = 'latest'
         WHERE user_id = ?`,
      ).run(
        JSON.stringify(["papers", "models"]),
        JSON.stringify(
          db
            .prepare("SELECT id FROM topics WHERE slug IN ('llms','agents','inference')")
            .all()
            .map((row) => (row as { id: string }).id),
        ),
        demoUserId,
      );
    } else {
      demoUserId = (
        db.prepare("SELECT id FROM users WHERE email = 'reader@quasar.local'").get() as
          | { id: string }
          | undefined
      )?.id ?? null;
    }
  }

  let itemsCreated = 0;
  let skipped = 0;
  for (const seed of SEED_ITEMS) {
    const exists = db.prepare("SELECT id FROM items WHERE canonical_url = ?").get(seed.url);
    if (exists) {
      skipped += 1;
      continue;
    }
    const source = db.prepare("SELECT * FROM sources WHERE key = ?").get(seed.sourceKey) as Source | undefined;
    if (!source) {
      skipped += 1;
      continue;
    }
    const publishedAt = new Date(Date.now() - seed.hoursAgo * 3_600_000).toISOString();
    upsertItem(db, source, {
      sourceKey: source.key,
      externalId: seed.externalId,
      canonicalUrl: seed.url,
      originalUrl: seed.url,
      title: seed.title,
      summary: seed.summary,
      contentExcerpt: seed.summary,
      contentType: seed.contentType,
      author: seed.author ?? null,
      organization: seed.organization ?? null,
      imageUrl: null,
      publishedAt,
      metadata: { ...(seed.metadata ?? {}), seed: true },
      topicSlugs: seed.topics,
      summaryStatus: "source",
    });
    itemsCreated += 1;
  }

  // Demo personal state, so the first run shows bookmarks and read/unread.
  if (demoUserId) {
    const items = db
      .prepare("SELECT id FROM items ORDER BY published_at DESC LIMIT 12")
      .all()
      .map((row) => (row as { id: string }).id);
    const state = db.prepare(
      `INSERT INTO user_item_state (user_id, item_id, is_read, is_bookmarked)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, item_id) DO UPDATE SET is_read = excluded.is_read, is_bookmarked = excluded.is_bookmarked`,
    );
    items.forEach((itemId, index) => {
      const isBookmarked = [2, 6, 10].includes(index) ? 1 : 0;
      const isRead = [0, 1, 4, 8].includes(index) ? 1 : 0;
      state.run(demoUserId, itemId, isRead, isBookmarked);
    });
  }

  return {
    sources: (db.prepare("SELECT COUNT(*) AS n FROM sources").get() as { n: number }).n,
    topics: (db.prepare("SELECT COUNT(*) AS n FROM topics").get() as { n: number }).n,
    itemsCreated,
    usersCreated,
    skipped,
  };
}
