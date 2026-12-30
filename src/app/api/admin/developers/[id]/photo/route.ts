import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { jsonError, messageFromError } from "@/lib/api";
import { assertSameOrigin } from "@/lib/auth/request";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import {
  clearDeveloperPhoto,
  MAX_DEVELOPER_PHOTO_BYTES,
  setDeveloperPhoto,
} from "@/lib/developers";

export const runtime = "nodejs";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!assertSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  if (user.role !== "admin") return jsonError("Admin access required.", 403);

  const { id } = await context.params;
  const form = await request.formData().catch(() => null);
  if (!form) return jsonError("Send a photo upload form.", 400);

  try {
    if (form.get("action") === "remove") {
      const developer = clearDeveloperPhoto(getDb(), id);
      return NextResponse.json({ ok: true, developer });
    }

    const entry = form.get("photo");
    if (!entry || typeof entry === "string" || !("arrayBuffer" in entry)) {
      return jsonError("Choose a photo file to upload.", 400);
    }
    if (entry.size === 0) return jsonError("Choose a non-empty photo file.", 400);
    if (entry.size > MAX_DEVELOPER_PHOTO_BYTES) {
      return jsonError("Photo must be 5 MB or smaller.", 400);
    }

    const bytes = new Uint8Array(await entry.arrayBuffer());
    const developer = setDeveloperPhoto(getDb(), id, bytes);
    return NextResponse.json({ ok: true, developer });
  } catch (error) {
    const message = messageFromError(error, "Could not update photo.");
    return jsonError(message, message === "Developer not found." ? 404 : 400);
  }
}
