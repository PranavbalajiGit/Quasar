import "server-only";

import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { DB } from "@/lib/db";
import { getDb } from "@/lib/db";
import { randomToken, sha256 } from "./password";
import type { SessionUser } from "@/types";

export const SESSION_COOKIE = "quasar_session";
const SESSION_DAYS = 30;

interface SessionRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: string;
  email: string;
  display_name: string;
  role: "admin" | "user";
  is_active: number;
}

export function createSession(db: DB, userId: string): { token: string; expiresAt: string } {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString();
  db.prepare(
    "INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)",
  ).run(crypto.randomUUID(), userId, sha256(token), expiresAt);
  // Opportunistic cleanup; cheap and keeps the table small.
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(new Date().toISOString());
  return { token, expiresAt };
}

export function sessionCookieOptions(expiresAt: string) {
  return {
    name: SESSION_COOKIE,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" || process.env.APP_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  };
}

export async function setSessionCookie(token: string, expiresAt: string): Promise<void> {
  const jar = await cookies();
  jar.set({ ...sessionCookieOptions(expiresAt), value: token });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set({ ...sessionCookieOptions(new Date(0).toISOString()), value: "" });
}

export function userFromToken(db: DB, token: string | undefined): SessionUser | null {
  if (!token || token.length < 20) return null;
  const row = db
    .prepare(
      `SELECT s.id, s.user_id, s.token_hash, s.expires_at, u.email, u.display_name, u.role, u.is_active
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
    .get(sha256(token)) as SessionRow | undefined;
  if (!row) return null;
  if (row.is_active !== 1) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(row.id);
    return null;
  }
  return {
    id: row.user_id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
  };
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  return userFromToken(getDb(), jar.get(SESSION_COOKIE)?.value);
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/feed");
  return user;
}

export async function logoutCurrentSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    getDb().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
  }
  await clearSessionCookie();
}
