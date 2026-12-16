import type { ContentType, NormalizedItem } from "@/types";
import { stripHtml, truncate } from "@/lib/utils";
import { AdapterError, type AdapterContext, type SourceAdapter } from "../base";
import { fetchText } from "../http";
import { inferContentType, normalizeItem, sourceDefaultContentType } from "../normalize";
import { asArray, textOf, xmlParser } from "../xml";

interface RssChannelItem {
  title?: unknown;
  link?: unknown;
  description?: unknown;
  encoded?: unknown;
  content?: unknown;
  summary?: unknown;
  guid?: unknown;
  id?: unknown;
  pubDate?: unknown;
  published?: unknown;
  updated?: unknown;
  date?: unknown;
  author?: unknown;
  creator?: unknown;
  category?: unknown;
  enclosure?: unknown;
  thumbnail?: unknown;
  image?: unknown;
}

function pickImage(item: RssChannelItem): string | null {
  const candidates = [item.thumbnail, item.image, item.enclosure, item.content];
  for (const candidate of candidates) {
    const record = asArray(candidate)[0] as Record<string, unknown> | undefined;
    if (!record || typeof record !== "object") continue;
    const url = record["@_url"] ?? record["@_href"] ?? record.url;
    if (typeof url === "string" && /^https?:\/\//.test(url)) return url;
  }
  return null;
}

function pickLink(item: RssChannelItem): string {
  const links = asArray(item.link) as (string | Record<string, unknown>)[];
  for (const link of links) {
    if (typeof link === "string" && /^https?:\/\//.test(link)) return link;
    if (link && typeof link === "object") {
      const href = link["@_href"] ?? link["#text"];
      const rel = link["@_rel"];
      if (typeof href === "string" && (!rel || rel === "alternate")) return href;
    }
  }
  return textOf(item.guid) || textOf(item.id);
}

function pickCategories(item: RssChannelItem): string[] {
  return asArray(item.category)
    .map((category) => {
      if (typeof category === "string") return category;
      if (category && typeof category === "object") {
        const record = category as Record<string, unknown>;
        return textOf(record["@_term"]) || textOf(record);
      }
      return "";
    })
    .filter((category) => category.length > 0 && category.length < 60);
}

function pickDate(item: RssChannelItem): string {
  return (
    textOf(item.pubDate) ||
    textOf(item.published) ||
    textOf(item.updated) ||
    textOf(item.date)
  );
}

function pickBody(item: RssChannelItem): string {
  return (
    textOf(item.encoded) ||
    textOf(item.description) ||
    textOf(item.summary) ||
    textOf(item.content)
  );
}

/** Generic RSS 2.0 / Atom adapter for admin-configured feeds. */
export class RssAdapter implements SourceAdapter {
  key = "rss";

  async fetchItems({ source, limit }: AdapterContext): Promise<NormalizedItem[]> {
    const url = source.feed_url || source.base_url;
    if (!url) throw new AdapterError("RSS source has no feed URL");
    const xml = await fetchText(url, { timeoutMs: 20_000, retries: 2 });

    let parsed: Record<string, unknown>;
    try {
      parsed = xmlParser.parse(xml) as Record<string, unknown>;
    } catch {
      throw new AdapterError("Feed returned malformed XML");
    }

    const rss = parsed.rss as Record<string, unknown> | undefined;
    const atom = parsed.feed as Record<string, unknown> | undefined;
    const channel = rss?.channel as Record<string, unknown> | undefined;
    const entries = channel ? asArray(channel.item) : asArray(atom?.entry);
    if (entries.length === 0) throw new AdapterError("Feed returned no entries");

    const channelTitle =
      textOf((channel?.title as unknown) ?? (atom?.title as unknown)) || source.name || source.key;
    const fallbackType: ContentType =
      source.key === "arxiv" ? "papers" : sourceDefaultContentType(source);

    const items: NormalizedItem[] = [];
    for (const raw of entries.slice(0, limit)) {
      const entry = raw as RssChannelItem;
      const link = pickLink(entry);
      const title = stripHtml(textOf(entry.title)).slice(0, 300);
      if (!link || !title) continue;

      const body = pickBody(entry);
      const cleanBody = stripHtml(body);
      const isTldr = source.key.includes("tldr");
      const summary = isTldr
        ? `Daily AI briefing from ${channelTitle}: ${cleanBody || title}. Open the issue for the full set of stories and links.`
        : cleanBody;
      const categories = pickCategories(entry);
      const author =
        textOf((entry.creator as unknown) ?? (entry.author as unknown)) ||
        (typeof entry.author === "object"
          ? textOf((entry.author as Record<string, unknown>)?.name)
          : "") ||
        null;

      items.push(
        normalizeItem({
          sourceKey: source.key,
          externalId: textOf(entry.guid) || textOf(entry.id) || link,
          url: link,
          title,
          summary,
          excerpt: truncate(cleanBody, 1000),
          contentType: inferContentType(`${title} ${cleanBody} ${categories.join(" ")}`, fallbackType),
          author,
          organization: channelTitle,
          imageUrl: pickImage(entry),
          publishedAt: pickDate(entry),
          topicHints: categories,
          metadata: {
            categories,
            feedTitle: channelTitle,
            excerpt: truncate(cleanBody, 800),
          },
        }),
      );
    }

    if (items.length === 0) throw new AdapterError("Feed contained no usable entries");
    return items;
  }
}
