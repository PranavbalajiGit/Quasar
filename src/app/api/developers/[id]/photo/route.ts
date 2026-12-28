import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getDeveloperPhoto } from "@/lib/developers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);

  const { id } = await context.params;
  const photo = getDeveloperPhoto(getDb(), id);
  if (!photo) return jsonError("Photo not found.", 404);

  const body = photo.data.buffer.slice(
    photo.data.byteOffset,
    photo.data.byteOffset + photo.data.byteLength,
  ) as ArrayBuffer;

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": photo.mime,
      "Content-Length": String(photo.data.byteLength),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
