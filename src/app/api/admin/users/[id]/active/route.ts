import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, messageFromError } from "@/lib/api";
import { assertSameOrigin } from "@/lib/auth/request";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { setUserActive } from "@/lib/user-data";

export const runtime = "nodejs";

const schema = z.object({ active: z.boolean() });

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!assertSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  if (user.role !== "admin") return jsonError("Admin access required.", 403);
  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid user state.", 400);
  try {
    setUserActive(getDb(), user.id, id, parsed.data.active);
    return NextResponse.json({ ok: true, active: parsed.data.active });
  } catch (error) {
    return jsonError(messageFromError(error, "Could not update user."), 400);
  }
}
