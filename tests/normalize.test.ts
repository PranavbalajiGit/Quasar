import { describe, expect, it } from "vitest";
import {
  canonicalizeUrl,
  fallbackExternalId,
  isSameStoryDate,
  normalizeTitle,
} from "@/lib/ingestion/urls";
import { inferContentType, normalizeItem, sourceDefaultContentType } from "@/lib/ingestion/normalize";
import { classifyTopics } from "@/lib/taxonomy";
import { makeSource } from "./support";

describe("canonicalizeUrl", () => {
  it("removes tracking parameters, fragments, www, and trailing slashes", () => {
    expect(
      canonicalizeUrl("http://www.Example.com/post/?utm_source=x&b=2&a=1&fbclid=abc#section"),
    ).toBe("https://example.com/post?a=1&b=2");
  });

  it("normalizes arXiv PDF and versioned links to the abstract page", () => {
    expect(canonicalizeUrl("https://arxiv.org/pdf/2612.01234v2.pdf")).toBe(
      "https://arxiv.org/abs/2612.01234",
    );
    expect(canonicalizeUrl("http://www.arxiv.org/abs/2612.01234v3")).toBe(
      "https://arxiv.org/abs/2612.01234",
    );
  });

  it("strips .git from GitHub repository links but keeps deeper paths", () => {
    expect(canonicalizeUrl("https://github.com/example/repo.git")).toBe(
      "https://github.com/example/repo",
    );
    expect(canonicalizeUrl("https://github.com/example/repo/releases/tag/v1.0")).toBe(
      "https://github.com/example/repo/releases/tag/v1.0",
    );
  });

  it("leaves an unparseable value intact and trims it", () => {
    expect(canonicalizeUrl("  not a url  ")).toBe("not a url");
  });
});

describe("normalizeTitle", () => {
  it("ignores punctuation, casing, and stop words", () => {
    expect(normalizeTitle("The State of AI: How Agents Are Changing Research")).toBe(
      "state ai agents changing research",
    );
  });

  it("ignores punctuation and casing when comparing titles", () => {
    expect(normalizeTitle("Introducing the New Open Model!")).toBe(
      normalizeTitle("introducing   new open model"),
    );
  });
});

describe("story dates and ids", () => {
  it("recognises dates within the dedupe window", () => {
    expect(isSameStoryDate("2026-12-10T10:00:00Z", "2026-12-11T09:00:00Z")).toBe(true);
    expect(isSameStoryDate("2026-12-10T10:00:00Z", "2026-12-14T10:00:00Z")).toBe(false);
    expect(isSameStoryDate("nonsense", "2026-12-10T10:00:00Z")).toBe(false);
  });

  it("builds a deterministic fallback external id", () => {
    expect(fallbackExternalId("rss", "https://example.com/post")).toBe(
      "rss:https://example.com/post",
    );
  });
});

describe("normalizeItem", () => {
  it("cleans HTML, truncates summaries, and canonicalizes the URL", () => {
    const item = normalizeItem({
      sourceKey: "rss",
      url: "https://example.com/post?utm_campaign=test",
      title: "  <b>A new model</b>  ",
      summary: `<p>${"A detailed summary. ".repeat(40)}</p>`,
      contentType: "models",
      publishedAt: "2026-12-10T10:00:00Z",
      topicHints: ["models"],
    });

    expect(item.title).toBe("A new model");
    expect(item.canonicalUrl).toBe("https://example.com/post");
    expect(item.summary.length).toBeLessThanOrEqual(461);
    expect(item.summaryStatus).toBe("excerpt");
    expect(item.publishedAt).toBeInstanceOf(Date);
    expect(item.topicSlugs).toContain("llms");
  });

  it("falls back to the title when the source has no summary", () => {
    const item = normalizeItem({
      sourceKey: "rss",
      url: "https://example.com/post",
      title: "A quiet update",
      contentType: "news",
    });
    expect(item.summary).toBe("A quiet update");
    expect(item.summaryStatus).toBe("none");
  });

  it("infers content types from text with a fallback", () => {
    expect(inferContentType("A new benchmark dataset released")).toBe("datasets");
    expect(inferContentType("Technical report and preprint on arXiv")).toBe("papers");
    expect(inferContentType("We released model weights and a checkpoint")).toBe("models");
    expect(inferContentType("An open-source library on GitHub")).toBe("repositories");
    expect(inferContentType("A new CLI tool and plugin", "news")).toBe("tools");
    expect(inferContentType("Company update", "news")).toBe("news");
  });

  it("maps known source keys to default content types", () => {
    expect(sourceDefaultContentType(makeSource({ key: "arxiv" }))).toBe("papers");
    expect(sourceDefaultContentType(makeSource({ key: "huggingface" }))).toBe("models");
    expect(sourceDefaultContentType(makeSource({ key: "github" }))).toBe("repositories");
    expect(sourceDefaultContentType(makeSource({ key: "tldr-ai" }))).toBe("news");
  });
});

describe("classifyTopics", () => {
  it("uses hints and keywords deterministically", () => {
    expect(classifyTopics("A new retrieval augmented generation benchmark", ["rag-search"])).toContain(
      "rag-search",
    );
    expect(classifyTopics("robot manipulation with embodied agents")).toContain("robotics");
    expect(classifyTopics("something completely unrelated", [])).toEqual(["llms"]);
  });
});
