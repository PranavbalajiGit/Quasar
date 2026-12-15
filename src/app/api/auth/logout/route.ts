import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/lib/auth/request";
import { logoutCurrentSession } from "@/lib/auth/session";
import { jsonError } from "@/lib/api";

export async function POST(request: NextRequest) {
  if (!assertSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  await logoutCurrentSession();
  return NextResponse.json({ ok: true });
}
