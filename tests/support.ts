import fs from "node:fs";
import type { Source } from "@/types";

export function fixture(name: string): string {
  return fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
}

export function fixtureJson<T>(name: string): T {
  return JSON.parse(fixture(name)) as T;
}

export function makeSource(overrides: Partial<Source> = {}): Source {
  return {
    id: "source-1",
    key: "test-feed",
    name: "Test Feed",
    source_type: "rss",
    base_url: "https://example.com",
    feed_url: "https://example.com/feed.xml",
    is_enabled: 1,
    poll_interval_minutes: 240,
    priority: 5,
    last_attempted_at: null,
    last_success_at: null,
    last_error: null,
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

export function mockFetch(handler: (url: string) => Response | Promise<Response>) {
  const calls: string[] = [];
  const fn = async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    return handler(url);
  };
  return { fn, calls };
}
