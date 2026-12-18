import type { Source } from "@/types";
import type { SourceAdapter } from "./base";
import { ArxivAdapter } from "./adapters/arxiv";
import { GitHubAdapter } from "./adapters/github";
import { HuggingFaceAdapter } from "./adapters/huggingface";
import { RssAdapter } from "./adapters/rss";

const specialized: Record<string, SourceAdapter> = {
  arxiv: new ArxivAdapter(),
  github: new GitHubAdapter(),
  huggingface: new HuggingFaceAdapter(),
};

const rss = new RssAdapter();

/**
 * Adapter registry. Unknown API-keyed sources are not fetched; any RSS/Atom
 * source added through the admin UI uses the generic feed adapter.
 */
export function getAdapter(source: Source): SourceAdapter | null {
  if (source.source_type === "rss" || source.source_type === "atom") return rss;
  return specialized[source.key] ?? null;
}

export function adapterKeys(): string[] {
  return Object.keys(specialized);
}
