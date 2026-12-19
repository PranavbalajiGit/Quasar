import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getFeed, parseFeedFilters } from "@/lib/feed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to read the feed.", 401);
  const db = getDb();
  // "latest" is the shared API default; the server-rendered page can seed the
  // user's preference explicitly by sending sort=top on the first request.
  const filters = parseFeedFilters(request.nextUrl.searchParams, { pageSize: 20 });
  const result = getFeed(db, user.id, filters);
  return NextResponse.json(
    { ok: true, ...result },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
