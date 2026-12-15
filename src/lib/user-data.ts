import crypto from "node:crypto";
import type { DB } from "@/lib/db";
import type { ContentType, Source, UserPreferences, UserRole } from "@/types";
import { CONTENT_TYPES } from "@/types";
import { hashPassword, randomToken, sha256 } from "@/lib/auth/password";
import { nowIso } from "@/lib/utils";

export function listSources(db: DB): Source[] {
  return db.prepare("SELECT * FROM sources ORDER BY priority ASC, name ASC").all<Source>();
}

export function listTopics(db: DB) {
  return db.prepare("SELECT * FROM topics ORDER BY name ASC").all() as {
    id: string;
    slug: string;
    name: string;
    description: string | null;
  }[];
}

export function savePreferences(
  db: DB,
  userId: string,
  input: Partial<UserPreferences>,
): UserPreferences {
  const current = db.prepare("SELECT * FROM user_preferences WHERE user_id = ?").get(userId);
  const validTopicIds = new Set(
    db.prepare("SELECT id FROM topics").all().map((row) => (row as { id: string }).id),
  );
  const validSourceIds = new Set(
    db.prepare("SELECT id FROM sources").all().map((row) => (row as { id: string }).id),
  );
  const filterIds = (ids: string[] | undefined, valid: Set<string>) =>
    (ids ?? []).filter((id) => valid.has(id));
  const types = (input.preferred_content_types ?? []).filter((type): type is ContentType =>
    (CONTENT_TYPES as readonly string[]).includes(type),
  );

  const existing = current as
    | {
        preferred_content_types: string;
        preferred_topic_ids: string;
        muted_topic_ids: string;
        muted_source_ids: string;
      }
    | undefined;
  const parse = (value: string | undefined) => {
    try {
      const parsed = JSON.parse(value ?? "[]");
      return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
    } catch {
      return [];
    }
  };

  const next: {
    types: ContentType[];
    preferredTopics: string[];
    mutedTopics: string[];
    mutedSources: string[];
    defaultSort: "latest" | "top";
    hideMuted: boolean;
  } = {
    types,
    preferredTopics: input.preferred_topic_ids ? filterIds(input.preferred_topic_ids, validTopicIds) : parse(existing?.preferred_topic_ids),
    mutedTopics: input.muted_topic_ids ? filterIds(input.muted_topic_ids, validTopicIds) : parse(existing?.muted_topic_ids),
    mutedSources: input.muted_source_ids ? filterIds(input.muted_source_ids, validSourceIds) : parse(existing?.muted_source_ids),
    defaultSort: input.default_sort === "top" ? "top" : input.default_sort === "latest" ? "latest" : "latest",
    hideMuted: Boolean(input.hide_muted),
  };

  db.prepare(
    `INSERT INTO user_preferences (user_id, preferred_content_types, preferred_topic_ids, muted_topic_ids, muted_source_ids, default_sort, hide_muted, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       preferred_content_types = excluded.preferred_content_types,
       preferred_topic_ids = excluded.preferred_topic_ids,
       muted_topic_ids = excluded.muted_topic_ids,
       muted_source_ids = excluded.muted_source_ids,
       default_sort = excluded.default_sort,
       hide_muted = excluded.hide_muted,
       updated_at = excluded.updated_at`,
  ).run(
    userId,
    JSON.stringify(next.types),
    JSON.stringify(next.preferredTopics),
    JSON.stringify(next.mutedTopics),
    JSON.stringify(next.mutedSources),
    next.defaultSort,
    next.hideMuted ? 1 : 0,
    nowIso(),
  );

  return {
    preferred_content_types: next.types,
    preferred_topic_ids: next.preferredTopics,
    muted_topic_ids: next.mutedTopics,
    muted_source_ids: next.mutedSources,
    default_sort: next.defaultSort,
    hide_muted: next.hideMuted,
  };
}

export function updateDisplayName(db: DB, userId: string, displayName: string): void {
  const name = displayName.trim().slice(0, 60);
  if (name.length < 2) throw new Error("Display name must be at least 2 characters.");
  db.prepare("UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?").run(name, nowIso(), userId);
}

export function listUsers(db: DB) {
  return db
    .prepare(
      `SELECT u.id, u.email, u.display_name, u.role, u.is_active, u.created_at,
              (SELECT COUNT(*) FROM user_item_state s WHERE s.user_id = u.id AND s.is_bookmarked = 1) AS bookmarks
       FROM users u ORDER BY u.created_at ASC`,
    )
    .all() as {
    id: string;
    email: string;
    display_name: string;
    role: UserRole;
    is_active: number;
    created_at: string;
    bookmarks: number;
  }[];
}

export function createInvite(
  db: DB,
  emailRaw: string,
  role: UserRole,
  invitedBy: string,
): { token: string; expiresAt: string; email: string } {
  const email = emailRaw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  const active = db.prepare("SELECT id FROM users WHERE email = ? AND is_active = 1").get(email);
  if (active) throw new Error("An active user with that email already exists.");

  const token = randomToken(24);
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
  const existing = db.prepare("SELECT id FROM invites WHERE email = ? AND accepted_at IS NULL").get(email) as
    | { id: string }
    | undefined;
  if (existing) {
    db.prepare("UPDATE invites SET token_hash = ?, role = ?, expires_at = ?, invited_by = ? WHERE id = ?").run(
      tokenHash,
      role,
      expiresAt,
      invitedBy,
      existing.id,
    );
  } else {
    db.prepare(
      "INSERT INTO invites (id, email, role, token_hash, invited_by, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(crypto.randomUUID(), email, role, tokenHash, invitedBy, expiresAt);
  }
  return { token, expiresAt, email };
}

export function pendingInvites(db: DB) {
  return db
    .prepare(
      `SELECT i.id, i.email, i.role, i.expires_at, i.created_at, u.display_name AS invited_by_name
       FROM invites i LEFT JOIN users u ON u.id = i.invited_by
       WHERE i.accepted_at IS NULL AND i.expires_at > ? ORDER BY i.created_at DESC`,
    )
    .all(nowIso()) as {
    id: string;
    email: string;
    role: UserRole;
    expires_at: string;
    created_at: string;
    invited_by_name: string | null;
  }[];
}

export function getInviteByToken(db: DB, token: string) {
  return db
    .prepare(
      `SELECT id, email, role, expires_at, accepted_at FROM invites WHERE token_hash = ?`,
    )
    .get(sha256(token)) as
    | { id: string; email: string; role: UserRole; expires_at: string; accepted_at: string | null }
    | undefined;
}

export function acceptInvite(
  db: DB,
  token: string,
  displayName: string,
  password: string,
): { userId: string } {
  const invite = getInviteByToken(db, token);
  if (!invite) throw new Error("This invite link is not valid.");
  if (invite.accepted_at) throw new Error("This invite has already been used.");
  if (new Date(invite.expires_at).getTime() < Date.now()) throw new Error("This invite has expired.");
  if (password.length < 10) throw new Error("Use a password with at least 10 characters.");
  const name = displayName.trim().slice(0, 60);
  if (name.length < 2) throw new Error("Enter your name.");

  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(invite.email);
  if (existing) throw new Error("An account with this email already exists.");

  const userId = crypto.randomUUID();
  db.transaction(() => {
    db.prepare(
      "INSERT INTO users (id, email, display_name, password_hash, role) VALUES (?, ?, ?, ?, ?)",
    ).run(userId, invite.email, name, hashPassword(password), invite.role);
    db.prepare("UPDATE invites SET accepted_at = ? WHERE id = ?").run(nowIso(), invite.id);
    db.prepare("INSERT INTO user_preferences (user_id) VALUES (?)").run(userId);
  })();
  return { userId };
}

export function setUserActive(db: DB, actingUserId: string, userId: string, active: boolean): void {
  if (actingUserId === userId && !active) throw new Error("You cannot disable your own account.");
  const user = db.prepare("SELECT role, is_active FROM users WHERE id = ?").get(userId) as
    | { role: UserRole; is_active: number }
    | undefined;
  if (!user) throw new Error("User not found.");
  if (user.role === "admin" && user.is_active === 1 && !active) {
    const admins = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND is_active = 1").get() as {
      n: number;
    };
    if (admins.n <= 1) throw new Error("At least one active admin must remain.");
  }
  db.prepare("UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?").run(
    active ? 1 : 0,
    nowIso(),
    userId,
  );
  if (!active) db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
}

export function toggleSource(db: DB, sourceId: string, enabled: boolean): void {
  db.prepare("UPDATE sources SET is_enabled = ?, updated_at = ? WHERE id = ?").run(
    enabled ? 1 : 0,
    nowIso(),
    sourceId,
  );
}

export function addRssSource(
  db: DB,
  input: { name: string; key: string; feedUrl: string; sourceType: "rss" | "atom"; priority: number },
): void {
  const name = input.name.trim().slice(0, 80);
  const key = input.key
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  if (!name || !key) throw new Error("Name and key are required.");
  let url: URL;
  try {
    url = new URL(input.feedUrl.trim());
  } catch {
    throw new Error("Enter a valid feed URL.");
  }
  if (!/^https?:$/.test(url.protocol)) throw new Error("Feed URL must use http or https.");
  db.prepare(
    `INSERT INTO sources (id, key, name, source_type, feed_url, base_url, is_enabled, poll_interval_minutes, priority)
     VALUES (?, ?, ?, ?, ?, ?, 1, 240, ?)`,
  ).run(crypto.randomUUID(), key, name, input.sourceType, url.toString(), url.origin, Math.max(1, Math.min(10, input.priority)));
}

export function listIngestionRuns(db: DB, limit = 15) {
  return db
    .prepare("SELECT * FROM ingestion_runs ORDER BY started_at DESC LIMIT ?")
    .all(limit) as import("@/types").IngestionRun[];
}

export function listSourceLogs(db: DB, runId: string) {
  return db
    .prepare("SELECT * FROM source_run_logs WHERE ingestion_run_id = ? ORDER BY started_at ASC")
    .all(runId) as import("@/types").SourceRunLog[];
}

export function adminStats(db: DB) {
  const users = db.prepare("SELECT COUNT(*) AS n FROM users WHERE is_active = 1").get() as { n: number };
  const items = db.prepare("SELECT COUNT(*) AS n FROM items").get() as { n: number };
  const runs = db.prepare("SELECT COUNT(*) AS n FROM ingestion_runs").get() as { n: number };
  const failedSources = db
    .prepare("SELECT COUNT(*) AS n FROM sources WHERE is_enabled = 1 AND last_error IS NOT NULL")
    .get() as { n: number };
  return { users: users.n, items: items.n, runs: runs.n, failedSources: failedSources.n };
}
