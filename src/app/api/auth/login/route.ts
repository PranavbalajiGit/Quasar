import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, clientIp } from "@/lib/auth/request";
import { createSession, setSessionCookie } from "@/lib/auth/session";
import { verifyPassword } from "@/lib/auth/password";
import { getDb } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { jsonError } from "@/lib/api";

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().trim().min(3).max(200),
  password: z.string().min(1).max(200),
});

export async function POST(request: NextRequest) {
  if (!assertSameOrigin(request)) return jsonError("Invalid request origin.", 403);

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonError("Enter your email and password.", 400);

  const email = parsed.data.email.toLowerCase();
  if (!rateLimit(`login:${clientIp(request)}:${email}`, 8, 10 * 60_000)) {
    return jsonError("Too many attempts. Try again in a few minutes.", 429);
  }

  const db = getDb();
  const user = db
    .prepare("SELECT id, email, display_name, role, password_hash, is_active FROM users WHERE email = ?")
    .get(email) as
    | {
        id: string;
        email: string;
        display_name: string;
        role: "admin" | "user";
        password_hash: string;
        is_active: number;
      }
    | undefined;

  if (!user || user.is_active !== 1 || !verifyPassword(parsed.data.password, user.password_hash)) {
    return jsonError("Email or password is incorrect.", 401);
  }

  const session = createSession(db, user.id);
  await setSessionCookie(session.token, session.expiresAt);
  return NextResponse.json({
    ok: true,
    user: { id: user.id, email: user.email, displayName: user.display_name, role: user.role },
  });
}
