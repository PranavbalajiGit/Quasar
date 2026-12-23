import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { assertSameOrigin } from "@/lib/auth/request";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { runIngestion } from "@/lib/ingestion/run";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  if (!assertSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  if (user.role !== "admin") return jsonError("Admin access required.", 403);
  if (!rateLimit(`ingest:${user.id}`, 1, 20_000)) {
    return jsonError("Ingestion was triggered recently. Wait a moment before trying again.", 429);
  }

  const result = await runIngestion(getDb(), {
    triggeredBy: `admin:${user.id}`,
    force: true,
    limitPerSource: Number(process.env.INGESTION_BATCH_SIZE || 40),
  });
  if (result.locked) return jsonError(result.message ?? "Ingestion is already running.", 409);
  return NextResponse.json({
    ok: result.status !== "failed",
    status: result.status,
    created: result.created,
    updated: result.updated,
    skipped: result.skipped,
    errors: result.errors,
    message: result.message,
    sources: result.sources.map((log) => ({
      source: log.source_key,
      status: log.status,
      fetched: log.items_fetched,
      created: log.items_created,
      updated: log.items_updated,
      error: log.error_message,
    })),
  });
}
