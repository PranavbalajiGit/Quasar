import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, messageFromError } from "@/lib/api";
import { assertSameOrigin } from "@/lib/auth/request";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { addRssSource } from "@/lib/user-data";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  key: z.string().trim().min(2).max(40),
  feedUrl: z.string().url().max(500),
  sourceType: z.enum(["rss", "atom"]),
  priority: z.number().int().min(1).max(10).default(5),
});

export async function POST(request: NextRequest) {
  if (!assertSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  if (user.role !== "admin") return jsonError("Admin access required.", 403);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Check the source details and try again.", 400);
  try {
    addRssSource(getDb(), parsed.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(messageFromError(error, "Could not add source."), 400);
  }
}
