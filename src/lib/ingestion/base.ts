import type { NormalizedItem, Source } from "@/types";

export interface AdapterContext {
  source: Source;
  limit: number;
  since?: Date;
}

export interface SourceAdapter {
  key: string;
  fetchItems(context: AdapterContext): Promise<NormalizedItem[]>;
}

export class AdapterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdapterError";
  }
}

/** Truncate a source error so tokens or gigantic bodies never hit the DB. */
export function sanitizeError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw
    .replace(/https?:\/\/[^\s)]+/g, (url) => {
      try {
        const parsed = new URL(url);
        parsed.username = "";
        parsed.password = "";
        for (const key of parsed.searchParams.keys()) {
          if (/token|key|secret|sig|auth/i.test(key)) parsed.searchParams.set(key, "[redacted]");
        }
        return parsed.toString();
      } catch {
        return "[url]";
      }
    })
    .replace(/(bearer|token|api[_-]?key)\s*[:=]\s*\S+/gi, "$1: [redacted]")
    .slice(0, 500);
}
