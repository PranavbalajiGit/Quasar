import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, clientIp } from "@/lib/auth/request";
import { createSession, setSessionCookie } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { acceptInvite } from "@/lib/user-data";
import { rateLimit } from "@/lib/rate-limit";
import { jsonError, messageFromError } from "@/lib/api";

export const runtime = "nodejs";

const schema = z.object({
  token: z.string().min(10).max(200),
  displayName: z.string().trim().min(2).max(60),
  password: z.string().min(10).max(200),
});

export async function POST(request: NextRequest) {
  if (!assertSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  if (!rateLimit(`invite:${clientIp(request)}`, 10, 10 * 60_000)) {
    return jsonError("Too many attempts. Try again later.", 429);
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Check the form and try again.", 400);

  try {
    const { userId } = acceptInvite(getDb(), parsed.data.token, parsed.data.displayName, parsed.data.password);
    const session = createSession(getDb(), userId);
    await setSessionCookie(session.token, session.expiresAt);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(messageFromError(error, "Could not accept invite."), 400);
  }
}
