import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { constantTimeEqual } from "@/lib/auth/password";
import { getDb } from "@/lib/db";
import { runIngestion } from "@/lib/ingestion/run";

export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return Boolean(token) && constantTimeEqual(token, secret);
}

export async function POST(request: NextRequest) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET is not configured on the server." },
      { status: 503 },
    );
  }
  if (!authorized(request)) return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });

  const result = await runIngestion(getDb(), {
    triggeredBy: "schedule",
    force: true,
    limitPerSource: Number(process.env.INGESTION_BATCH_SIZE || 40),
  });
  return NextResponse.json(
    {
      ok: result.status !== "failed",
      status: result.status,
      created: result.created,
      updated: result.updated,
      skipped: result.skipped,
      errors: result.errors,
      locked: result.locked,
      message: result.message,
    },
    { status: result.locked ? 409 : 200 },
  );
}
