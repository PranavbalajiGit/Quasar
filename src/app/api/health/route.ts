import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const check = db.prepare("SELECT 1 AS ok").get() as { ok: number };
    const items = (db.prepare("SELECT COUNT(*) AS n FROM items").get() as { n: number }).n;
    const lastRefresh = (
      db.prepare("SELECT MAX(last_success_at) AS ts FROM sources").get() as { ts: string | null }
    ).ts;
    const lastRun = db
      .prepare("SELECT status, started_at, finished_at FROM ingestion_runs ORDER BY started_at DESC LIMIT 1")
      .get() as { status: string; started_at: string; finished_at: string | null } | undefined;

    return NextResponse.json({
      ok: check.ok === 1,
      service: "quasar",
      timestamp: new Date().toISOString(),
      database: "ok",
      items,
      lastRefresh,
      lastRun: lastRun ?? null,
    });
  } catch {
    return NextResponse.json(
      { ok: false, service: "quasar", timestamp: new Date().toISOString(), database: "error" },
      { status: 503 },
    );
  }
}
