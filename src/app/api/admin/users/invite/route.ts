import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, messageFromError } from "@/lib/api";
import { assertSameOrigin } from "@/lib/auth/request";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { createInvite } from "@/lib/user-data";

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().trim().email().max(200),
  role: z.enum(["admin", "user"]).default("user"),
});

export async function POST(request: NextRequest) {
  if (!assertSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  if (user.role !== "admin") return jsonError("Admin access required.", 403);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Enter a valid email address.", 400);
  try {
    const invite = createInvite(getDb(), parsed.data.email, parsed.data.role, user.id);
    return NextResponse.json({ ok: true, token: invite.token, email: invite.email, expiresAt: invite.expiresAt });
  } catch (error) {
    return jsonError(messageFromError(error, "Could not create invite."), 400);
  }
}
