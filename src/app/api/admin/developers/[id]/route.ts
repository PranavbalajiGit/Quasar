import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, messageFromError } from "@/lib/api";
import { assertSameOrigin } from "@/lib/auth/request";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { updateDeveloperDetails } from "@/lib/developers";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  roleTitle: z.string().max(80).optional(),
  bio: z.string().max(500).optional(),
  linkedinUrl: z.string().trim().url().max(500),
});

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!assertSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  if (user.role !== "admin") return jsonError("Admin access required.", 403);

  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Check the developer details and try again.", 400);

  try {
    const developer = updateDeveloperDetails(getDb(), id, parsed.data);
    return NextResponse.json({ ok: true, developer });
  } catch (error) {
    const message = messageFromError(error, "Could not update developer.");
    return jsonError(message, message === "Developer not found." ? 404 : 400);
  }
}
