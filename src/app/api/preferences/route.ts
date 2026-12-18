import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, messageFromError } from "@/lib/api";
import { assertSameOrigin } from "@/lib/auth/request";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { savePreferences, updateDisplayName } from "@/lib/user-data";

export const runtime = "nodejs";

const schema = z.object({
  preferred_content_types: z
    .array(z.enum(["news", "papers", "models", "repositories", "datasets", "tools"]))
    .max(20)
    .optional(),
  preferred_topic_ids: z.array(z.string()).max(100).optional(),
  muted_topic_ids: z.array(z.string()).max(100).optional(),
  muted_source_ids: z.array(z.string()).max(100).optional(),
  default_sort: z.enum(["latest", "top"]).optional(),
  hide_muted: z.boolean().optional(),
  display_name: z.string().trim().min(2).max(60).optional(),
});

export async function POST(request: NextRequest) {
  if (!assertSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to update preferences.", 401);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Check the form and try again.", 400);

  try {
    const db = getDb();
    if (parsed.data.display_name) updateDisplayName(db, user.id, parsed.data.display_name);
    const { display_name: _displayName, ...preferences } = parsed.data;
    const saved = savePreferences(db, user.id, preferences);
    return NextResponse.json({ ok: true, preferences: saved });
  } catch (error) {
    return jsonError(messageFromError(error, "Could not save preferences."), 400);
  }
}
