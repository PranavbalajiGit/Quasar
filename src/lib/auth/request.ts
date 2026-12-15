import type { NextRequest } from "next/server";

/**
 * Lightweight CSRF defence for cookie-authenticated mutations: if a browser
 * sends an Origin header it must match our own origin. Non-browser clients
 * (cron, curl) are still protected by bearer secrets or session cookies.
 */
export function assertSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const allowed = new Set<string>();
  allowed.add(request.nextUrl.origin);
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) {
    try {
      allowed.add(new URL(configured).origin);
    } catch {
      // Ignore malformed configuration; request origin still applies.
    }
  }
  return allowed.has(origin);
}

export function clientIp(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local"
  );
}
