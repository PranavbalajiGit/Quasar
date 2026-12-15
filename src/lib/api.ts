import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import type { SessionUser } from "@/types";

export function jsonError(message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function apiUser(): Promise<SessionUser | null> {
  return getSessionUser();
}

export async function apiAdmin(): Promise<{ user: SessionUser } | { response: NextResponse }> {
  const user = await apiUser();
  if (!user) return { response: jsonError("Sign in to continue.", 401) };
  if (user.role !== "admin") return { response: jsonError("Admin access required.", 403) };
  return { user };
}

export function messageFromError(error: unknown, fallback = "Something went wrong."): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
