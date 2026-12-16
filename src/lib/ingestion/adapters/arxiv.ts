import type { NormalizedItem } from "@/types";
import { truncate } from "@/lib/utils";
import { AdapterError, type AdapterContext, type SourceAdapter } from "../base";
import { fetchText } from "../http";
import { normalizeItem } from "../normalize";
import { asArray, textOf, xmlParser } from "../xml";

const CATEGORY_TOPICS: Record<string, string[]> = {
  "cs.AI": ["llms", "agents"],
  "cs.CL": ["nlp", "llms"],
  "cs.CV": ["computer-vision", "multimodal"],
  "cs.LG": ["llms", "training"],
  "cs.RO": ["robotics"],
  "cs.SD": ["speech-audio"],
  "eess.AS": ["speech-audio"],
  "cs.IR": ["rag-search"],
  "cs.MA": ["agents"],
  "cs.CR": ["safety-security"],
  "stat.ML": ["llms", "training"],
};

interface ArxivEntry {
  id?: string;
  title?: unknown;
  summary?: unknown;
  published?: string;
  updated?: string;
  author?: unknown;
  link?: unknown;
  category?: unknown;
  primary_category?: Record<string, unknown>;
  comment?: unknown;
  journal_ref?: unknown;
}

/**
 * arXiv API — https://info.arxiv.org/help/api/index.html
 * Public, no authentication, one request per 3 seconds requested by policy.
 */
export class ArxivAdapter implements SourceAdapter {
  key = "arxiv";

  async fetchItems({ source, limit }: AdapterContext): Promise<NormalizedItem[]> {
    const query = encodeURIComponent("cat:cs.AI OR cat:cs.LG OR cat:cs.CL OR cat:cs.CV OR cat:cs.RO");
    const url = `${source.base_url ?? "https://export.arxiv.org/api/query"}?search_query=${query}&sortBy=submittedDate&sortOrder=descending&start=0&max_results=${Math.min(limit, 50)}`;
    const xml = await fetchText(url, { timeoutMs: 20_000, retries: 2 });
    let parsed: { feed?: { entry?: ArxivEntry | ArxivEntry[] } };
    try {
      parsed = xmlParser.parse(xml);
    } catch {
      throw new AdapterError("arXiv returned malformed XML");
    }

    const entries = asArray(parsed.feed?.entry);
    if (entries.length === 0) throw new AdapterError("arXiv returned no entries");

    return entries.flatMap((entry) => {
      const rawId = textOf(entry.id);
      if (!rawId) return [];
      const idMatch = rawId.match(/([a-z-]+\/\d{7}|\d{4}\.\d{4,5})(?:v\d+)?$/i);
      const arxivId = idMatch?.[1] ?? rawId;
      const categories = asArray(entry.category)
        .map((category) => (category as Record<string, unknown>)?.["@_term"])
        .filter((term): term is string => typeof term === "string");
      const primary = entry.primary_category?.["@_term"];
      if (typeof primary === "string" && !categories.includes(primary)) categories.unshift(primary);

      const authors = asArray(entry.author)
        .map((author) => textOf((author as Record<string, unknown>)?.name))
        .filter(Boolean);

      const links = asArray(entry.link) as Record<string, unknown>[];
      const absLink = links.find((link) => link["@_rel"] === "alternate")?.["@_href"];
      const pdfLink = links.find((link) => link["@_type"] === "application/pdf")?.["@_href"];
      const absUrl = `https://arxiv.org/abs/${arxivId}`;

      return [
        normalizeItem({
          sourceKey: this.key,
          externalId: arxivId,
          url: typeof absLink === "string" ? absLink : absUrl,
          title: textOf(entry.title).replace(/\s+/g, " "),
          summary: textOf(entry.summary),
          excerpt: textOf(entry.summary),
          contentType: "papers",
          author: authors.slice(0, 4).join(", ") || null,
          organization: "arXiv",
          imageUrl: null,
          publishedAt: entry.published ?? entry.updated,
          topicHints: categories.flatMap((category) => CATEGORY_TOPICS[category] ?? []),
          metadata: {
            arxivId,
            categories,
            primaryCategory: primary ?? null,
            pdfUrl: typeof pdfLink === "string" ? pdfLink : `https://arxiv.org/pdf/${arxivId}`,
            comment: textOf(entry.comment) || null,
            journalRef: textOf(entry.journal_ref) || null,
            authors,
            excerpt: truncate(textOf(entry.summary), 900),
          },
        }),
      ];
    });
  }
}
