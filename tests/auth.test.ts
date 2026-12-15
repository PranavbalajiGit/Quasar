import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/lib/db";
import { createTestDb } from "@/lib/db";
import {
  constantTimeEqual,
  hashPassword,
  randomToken,
  sha256,
  verifyPassword,
} from "@/lib/auth/password";
import { assertSameOrigin, clientIp } from "@/lib/auth/request";
import { createSession, userFromToken } from "@/lib/auth/session";
import {
  acceptInvite,
  createInvite,
  getInviteByToken,
  pendingInvites,
  setUserActive,
  updateDisplayName,
} from "@/lib/user-data";
import type { UserRole } from "@/types";

let db: DB;
let adminId: string;
let readerId: string;

function insertUser(
  email: string,
  role: UserRole = "user",
  options: { active?: boolean; password?: string } = {},
): string {
  const id = crypto.randomUUID();
  db.prepare(
    "INSERT INTO users (id, email, display_name, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(
    id,
    email,
    email.split("@")[0],
    hashPassword(options.password ?? "correct-horse-battery"),
    role,
    options.active === false ? 0 : 1,
  );
  db.prepare("INSERT INTO user_preferences (user_id) VALUES (?)").run(id);
  return id;
}

function request(url: string, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(url, { method: "POST", headers });
}

beforeEach(() => {
  db = createTestDb();
  adminId = insertUser("admin@example.com", "admin");
  readerId = insertUser("reader@example.com", "user");
});

afterEach(() => {
  db.close();
  delete process.env.NEXT_PUBLIC_APP_URL;
});

describe("password hashing", () => {
  it("stores a salted scrypt hash and verifies it", () => {
    const stored = hashPassword("a-long-enough-password");
    expect(stored).toMatch(/^scrypt\$\d+\$\d+\$\d+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    expect(stored).not.toContain("a-long-enough-password");
    expect(verifyPassword("a-long-enough-password", stored)).toBe(true);
    expect(verifyPassword("wrong-password", stored)).toBe(false);
  });

  it("uses a fresh salt for every hash and rejects malformed records", () => {
    const first = hashPassword("same-password");
    const second = hashPassword("same-password");
    expect(first).not.toBe(second);
    expect(verifyPassword("same-password", "not-a-hash")).toBe(false);
    expect(verifyPassword("same-password", "")).toBe(false);
  });

  it("compares tokens in constant time without throwing on length mismatch", () => {
    const token = randomToken(24);
    expect(constantTimeEqual(token, token)).toBe(true);
    expect(constantTimeEqual(token, `${token}x`)).toBe(false);
    expect(sha256("abc")).toHaveLength(64);
    expect(randomToken(16)).not.toBe(randomToken(16));
  });
});

describe("sessions", () => {
  it("creates a session whose raw token is never stored", () => {
    const session = createSession(db, readerId);
    expect(session.token.length).toBeGreaterThan(20);
    const row = db.prepare("SELECT token_hash FROM sessions WHERE user_id = ?").get(readerId) as {
      token_hash: string;
    };
    expect(row.token_hash).toBe(sha256(session.token));
    expect(row.token_hash).not.toBe(session.token);
  });

  it("resolves a valid token to the session user", () => {
    const session = createSession(db, readerId);
    const user = userFromToken(db, session.token);
    expect(user).toEqual({
      id: readerId,
      email: "reader@example.com",
      displayName: "reader",
      role: "user",
    });
    expect(userFromToken(db, "made-up-token-that-is-long-enough")).toBeNull();
    expect(userFromToken(db, undefined)).toBeNull();
    expect(userFromToken(db, "short")).toBeNull();
  });

  it("rejects inactive users and expired sessions", () => {
    const session = createSession(db, readerId);
    db.prepare("UPDATE sessions SET expires_at = ? WHERE user_id = ?").run(
      new Date(Date.now() - 1000).toISOString(),
      readerId,
    );
    expect(userFromToken(db, session.token)).toBeNull();
    const count = db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?").get(readerId) as {
      n: number;
    };
    expect(count.n).toBe(0);

    db.prepare("UPDATE users SET is_active = 0 WHERE id = ?").run(readerId);
    const fresh = createSession(db, readerId);
    expect(userFromToken(db, fresh.token)).toBeNull();
  });

  it("cleans expired sessions opportunistically on creation", () => {
    const stale = createSession(db, adminId);
    db.prepare("UPDATE sessions SET expires_at = ? WHERE user_id = ?").run(
      new Date(Date.now() - 1000).toISOString(),
      adminId,
    );
    createSession(db, readerId);
    const remaining = db
      .prepare("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?")
      .get(adminId) as { n: number };
    expect(remaining.n).toBe(0);
    expect(userFromToken(db, stale.token)).toBeNull();
  });
});

describe("invites", () => {
  it("validates and normalizes email addresses", () => {
    expect(() => createInvite(db, "not-an-email", "user", adminId)).toThrow(/valid email/i);
    expect(() => createInvite(db, "reader@example.com", "user", adminId)).toThrow(/already exists/i);
    const invite = createInvite(db, "  NEW@Example.COM ", "user", adminId);
    expect(invite.email).toBe("new@example.com");
  });

  it("issues a one-time token that creates the account", () => {
    const invite = createInvite(db, "new@example.com", "admin", adminId);
    expect(getInviteByToken(db, invite.token)?.email).toBe("new@example.com");
    expect(getInviteByToken(db, "bogus-token")).toBeUndefined();

    const result = acceptInvite(db, invite.token, "  New Person  ", "a-secure-password");
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(result.userId) as {
      email: string;
      display_name: string;
      role: string;
      is_active: number;
    };
    expect(user).toMatchObject({
      email: "new@example.com",
      display_name: "New Person",
      role: "admin",
      is_active: 1,
    });
    const prefs = db
      .prepare("SELECT COUNT(*) AS n FROM user_preferences WHERE user_id = ?")
      .get(result.userId) as { n: number };
    expect(prefs.n).toBe(1);

    expect(() => acceptInvite(db, invite.token, "Again", "a-secure-password")).toThrow(
      /already been used/i,
    );
  });

  it("rejects weak passwords, short names, and expired invites", () => {
    const invite = createInvite(db, "new@example.com", "user", adminId);
    expect(() => acceptInvite(db, invite.token, "New Person", "short")).toThrow(/at least 10/i);
    expect(() => acceptInvite(db, invite.token, "A", "a-secure-password")).toThrow(/your name/i);

    db.prepare("UPDATE invites SET expires_at = ? WHERE email = ?").run(
      new Date(Date.now() - 1000).toISOString(),
      "new@example.com",
    );
    expect(() => acceptInvite(db, invite.token, "New Person", "a-secure-password")).toThrow(
      /expired/i,
    );
  });

  it("reissues a pending invite and invalidates the previous token", () => {
    const first = createInvite(db, "new@example.com", "user", adminId);
    const second = createInvite(db, "new@example.com", "admin", adminId);
    expect(first.token).not.toBe(second.token);
    expect(getInviteByToken(db, first.token)).toBeUndefined();
    expect(getInviteByToken(db, second.token)?.role).toBe("admin");
    const rows = db.prepare("SELECT COUNT(*) AS n FROM invites WHERE email = ?").get(
      "new@example.com",
    ) as { n: number };
    expect(rows.n).toBe(1);
  });

  it("lists only pending, unexpired invites", () => {
    createInvite(db, "pending@example.com", "user", adminId);
    createInvite(db, "expired@example.com", "user", adminId);
    createInvite(db, "accepted@example.com", "user", adminId);
    db.prepare("UPDATE invites SET expires_at = ? WHERE email = ?").run(
      new Date(Date.now() - 1000).toISOString(),
      "expired@example.com",
    );
    db.prepare("UPDATE invites SET accepted_at = ? WHERE email = ?").run(
      new Date().toISOString(),
      "accepted@example.com",
    );

    expect(pendingInvites(db).map((invite) => invite.email)).toEqual(["pending@example.com"]);
  });
});

describe("user administration", () => {
  it("prevents disabling yourself", () => {
    expect(() => setUserActive(db, adminId, adminId, false)).toThrow(/your own account/i);
  });

  it("keeps at least one active admin", () => {
    const inactiveAdmin = insertUser("second-admin@example.com", "admin", { active: false });
    expect(() => setUserActive(db, inactiveAdmin, adminId, false)).toThrow(/active admin/i);
  });

  it("disables a user and revokes their sessions", () => {
    const session = createSession(db, readerId);
    setUserActive(db, adminId, readerId, false);
    expect(userFromToken(db, session.token)).toBeNull();
    const row = db.prepare("SELECT is_active FROM users WHERE id = ?").get(readerId) as {
      is_active: number;
    };
    expect(row.is_active).toBe(0);

    setUserActive(db, adminId, readerId, true);
    const renewed = createSession(db, readerId);
    expect(userFromToken(db, renewed.token)?.id).toBe(readerId);
  });

  it("validates display names", () => {
    updateDisplayName(db, readerId, "  Ada Lovelace  ");
    expect(
      (db.prepare("SELECT display_name FROM users WHERE id = ?").get(readerId) as {
        display_name: string;
      }).display_name,
    ).toBe("Ada Lovelace");
    expect(() => updateDisplayName(db, readerId, "x")).toThrow(/at least 2/i);
  });
});

describe("same-origin checks", () => {
  it("allows non-browser requests without an Origin header", () => {
    expect(assertSameOrigin(request("http://localhost:3000/api/test"))).toBe(true);
  });

  it("allows the request's own origin and configured app origin", () => {
    expect(
      assertSameOrigin(
        request("http://localhost:3000/api/test", { origin: "http://localhost:3000" }),
      ),
    ).toBe(true);

    process.env.NEXT_PUBLIC_APP_URL = "https://quasar.example.com";
    expect(
      assertSameOrigin(
        request("http://localhost:3000/api/test", { origin: "https://quasar.example.com" }),
      ),
    ).toBe(true);
  });

  it("rejects a foreign origin even when it is configured elsewhere", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://quasar.example.com";
    expect(
      assertSameOrigin(request("http://localhost:3000/api/test", { origin: "https://evil.example" })),
    ).toBe(false);
  });

  it("derives a client IP for rate limiting", () => {
    expect(clientIp(request("http://localhost:3000", { "x-forwarded-for": "1.2.3.4, 5.6.7.8" }))).toBe(
      "1.2.3.4",
    );
    expect(clientIp(request("http://localhost:3000", { "x-real-ip": "9.9.9.9" }))).toBe("9.9.9.9");
    expect(clientIp(request("http://localhost:3000"))).toBe("local");
  });
});
