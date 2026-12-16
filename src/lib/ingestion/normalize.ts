import type { ContentType, NormalizedItem, Source } from "@/types";
import { safeDate, stripHtml, truncate } from "@/lib/utils";
import { classifyTopics } from "@/lib/taxonomy";
import { canonicalizeUrl } from "./urls";

export interface NormalizeInput {
  sourceKey: string;
  externalId?: string | null;
  url: string;
  title: string;
  summary?: string | null;
  excerpt?: string | null;
  contentType: ContentType;
  author?: string | null;
  organization?: string | null;
  imageUrl?: string | null;
  publishedAt?: unknown;
  metadata?: Record<string, unknown>;
  topicHints?: string[];
  summaryStatus?: "source" | "llm" | "excerpt" | "none";
  relevanceHint?: number;
}

function clean(value: string | null | undefined): string {
  return stripHtml(value ?? "").trim();
}

function cleanSummary(text: string, fallbackTitle: string): { summary: string; status: "source" | "excerpt" | "none" } {
  const cleaned = clean(text);
  if (cleaned.length >= 40) {
    return { summary: truncate(cleaned, 460), status: cleaned.length > 480 ? "excerpt" : "source" };
  }
  if (cleaned.length > 0) {
    return { summary: cleaned, status: "source" };
  }
  return { summary: fallbackTitle, status: "none" };
}

export function inferContentType(text: string, fallback: ContentType = "news"): ContentType {
  const haystack = text.toLowerCase();
  if (/\b(dataset|benchmark suite|data set|corpus)\b/.test(haystack)) return "datasets";
  if (/\b(paper|preprint|arxiv|technical report|research)\b/.test(haystack)) return "papers";
  if (/\b(release|released|model weights|open weights|checkpoint|model card)\b/.test(haystack)) return "models";
  if (/\b(repository|github|open-source project|open source project|library|sdk)\b/.test(haystack)) return "repositories";
  if (/\b(tool|framework|cli|plugin|extension|platform)\b/.test(haystack)) return "tools";
  return fallback;
}

/** Turn adapter output into the invariant shape the pipeline stores. */
export function normalizeItem(input: NormalizeInput): NormalizedItem {
  const title = clean(input.title).slice(0, 300) || "Untitled update";
  const rawSummary = input.summary ?? input.excerpt ?? "";
  const { summary, status } = cleanSummary(rawSummary, title);
  const topicHints = input.topicHints ?? [];
  const topics = classifyTopics(`${title} ${summary} ${topicHints.join(" ")}`, topicHints);
  const url = canonicalizeUrl(input.url);
  const published = safeDate(input.publishedAt, new Date());

  const metadata = { ...(input.metadata ?? {}) };
  if (!metadata.excerpt && input.excerpt) metadata.excerpt = truncate(clean(input.excerpt), 800);

  return {
    sourceKey: input.sourceKey,
    externalId: input.externalId?.toString().slice(0, 200) || null,
    canonicalUrl: url,
    originalUrl: input.url,
    title,
    summary,
    contentExcerpt: input.excerpt ? truncate(clean(input.excerpt), 1200) : null,
    contentType: input.contentType,
    author: input.author ? clean(input.author).slice(0, 160) : null,
    organization: input.organization ? clean(input.organization).slice(0, 160) : null,
    imageUrl: input.imageUrl || null,
    publishedAt: published,
    metadata,
    topicSlugs: topics,
    summaryStatus: input.summaryStatus ?? status,
    relevanceHint: input.relevanceHint,
  };
}

export function sourceDefaultContentType(source: Source): ContentType {
  switch (source.key) {
    case "arxiv":
      return "papers";
    case "huggingface":
      return "models";
    case "github":
      return "repositories";
    default:
      return "news";
  }
}
