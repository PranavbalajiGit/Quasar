import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/api";
import { assertSameOrigin } from "@/lib/auth/request";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { setItemState } from "@/lib/feed";

export const runtime = "nodejs";

const schema = z
  .object({
    isRead: z.boolean().optional(),
    isBookmarked: z.boolean().optional(),
  })
  .refine((value) => value.isRead !== undefined || value.isBookmarked !== undefined, {
    message: "Nothing to update.",
  });

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!assertSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to update items.", 401);
  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid state update.", 400);

  try {
    // The user id always comes from the session — never from the request body.
    const state = setItemState(getDb(), user.id, id, parsed.data);
    return NextResponse.json({ ok: true, state });
  } catch (error) {
    if (error instanceof Error && error.message === "Item not found") {
      return jsonError("Item not found.", 404);
    }
    return jsonError("Could not update item.", 500);
  }
}
