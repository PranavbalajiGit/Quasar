import { afterEach, describe, expect, it, vi } from "vitest";
import { RssAdapter } from "@/lib/ingestion/adapters/rss";
import { ArxivAdapter } from "@/lib/ingestion/adapters/arxiv";
import { GitHubAdapter } from "@/lib/ingestion/adapters/github";
import { HuggingFaceAdapter } from "@/lib/ingestion/adapters/huggingface";
import { fixtureJson, fixture, makeSource } from "./support";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubXml(xml: string) {
  const fetchMock = vi.fn(async () => new Response(xml, { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("RssAdapter", () => {
  it("parses RSS and normalizes fields, URLs, and topics", async () => {
    stubXml(fixture("rss.xml"));
    const items = await new RssAdapter().fetchItems({
      source: makeSource(),
      limit: 10,
    });

    expect(items).toHaveLength(2);
    const [first, second] = items;
    expect(first.title).toBe("New open-weight model released with strong benchmarks");
    expect(first.canonicalUrl).toBe("https://example.com/posts/model");
    expect(first.externalId).toBe("post-1");
    expect(first.author).toBe("Jane Doe");
    expect(first.organization).toBe("Test AI Feed");
    expect(first.metadata?.categories).toEqual(["models", "open-source"]);
    expect(first.topicSlugs?.length).toBeGreaterThan(0);
    expect(second.contentType).toBe("datasets");
  });

  it("parses Atom feeds with href links and author names", async () => {
    stubXml(fixture("atom.xml"));
    const items = await new RssAdapter().fetchItems({
      source: makeSource({ key: "atom-feed", source_type: "atom" }),
      limit: 10,
    });

    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("Introducing a multimodal agent framework");
    expect(items[0].canonicalUrl).toBe("https://example.org/posts/agent-framework");
    expect(items[0].author).toBe("Example Research");
    expect(items[0].contentType).toBe("repositories");
    expect(items[0].summaryStatus).toBe("source");
  });

  it("throws a useful adapter error when a feed has no entries", async () => {
    stubXml("<?xml version=\"1.0\"?><rss><channel><title>Empty</title></channel></rss>");
    await expect(
      new RssAdapter().fetchItems({ source: makeSource(), limit: 5 }),
    ).rejects.toThrow(/no entries/i);
  });

  it("throws for malformed XML", async () => {
    stubXml("<rss><channel><item></rss>");
    await expect(
      new RssAdapter().fetchItems({ source: makeSource(), limit: 5 }),
    ).rejects.toThrow(/malformed XML|no entries|no usable entries/i);
  });
});

describe("ArxivAdapter", () => {
  it("parses entries, authors, categories, and PDF metadata", async () => {
    stubXml(fixture("arxiv.xml"));
    const items = await new ArxivAdapter().fetchItems({
      source: makeSource({
        key: "arxiv",
        source_type: "api",
        feed_url: null,
        base_url: "https://export.arxiv.org/api/query",
      }),
      limit: 5,
    });

    expect(items).toHaveLength(1);
    const item = items[0];
    expect(item.externalId).toBe("2612.01234");
    expect(item.canonicalUrl).toBe("https://arxiv.org/abs/2612.01234");
    expect(item.contentType).toBe("papers");
    expect(item.author).toBe("Ada Lovelace, Grace Hopper");
    expect(item.metadata?.arxivId).toBe("2612.01234");
    expect(item.metadata?.categories).toEqual(["cs.LG", "cs.CL"]);
    expect(item.metadata?.pdfUrl).toContain("/pdf/2612.01234");
    expect(item.topicSlugs).toContain("training");
  });

  it("declares a useful error when arXiv returns no entries", async () => {
    stubXml("<feed xmlns=\"http://www.w3.org/2005/Atom\"><title>Empty</title></feed>");
    await expect(
      new ArxivAdapter().fetchItems({ source: makeSource({ key: "arxiv" }), limit: 5 }),
    ).rejects.toThrow(/no entries/i);
  });
});

describe("GitHubAdapter", () => {
  it("maps trending repositories and their latest release", async () => {
    const search = fixtureJson<Record<string, unknown>>("github-search.json");
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/releases?")) {
        return Response.json([
          {
            id: 99,
            tag_name: "v2.0.0",
            name: "Agent Runtime v2",
            body: "Faster tracing and a new evaluation harness for tool-using agents.",
            html_url: "https://github.com/example/agent-runtime/releases/tag/v2.0.0",
            published_at: "2026-12-08T12:00:00Z",
            created_at: "2026-12-08T12:00:00Z",
            prerelease: false,
          },
        ]);
      }
      return Response.json(search);
    });
    vi.stubGlobal("fetch", fetchMock);

    const items = await new GitHubAdapter().fetchItems({
      source: makeSource({ key: "github", source_type: "api", feed_url: null }),
      limit: 2,
    });

    expect(items.length).toBeGreaterThanOrEqual(2);
    const repo = items.find((item) => item.externalId === "424242");
    expect(repo?.title).toBe("example/agent-runtime");
    expect(repo?.contentType).toBe("repositories");
    expect(repo?.metadata?.stars).toBe(12400);
    expect(repo?.summary).toContain("12,400 stars");
    const release = items.find((item) => item.externalId === "release:99");
    expect(release?.title).toContain("Agent Runtime v2");
    expect(release?.publishedAt).toBeInstanceOf(Date);
  });

  it("fails independently when no repository is returned", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ total_count: 0, items: [] })),
    );
    await expect(
      new GitHubAdapter().fetchItems({
        source: makeSource({ key: "github", source_type: "api" }),
        limit: 2,
      }),
    ).rejects.toThrow(/no repositories/i);
  });
});

describe("HuggingFaceAdapter", () => {
  it("combines papers, models, and datasets from independent endpoints", async () => {
    const papers = fixtureJson<unknown[]>("hf-papers.json");
    const models = fixtureJson<unknown[]>("hf-models.json");
    const datasets = fixtureJson<unknown[]>("hf-datasets.json");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/daily_papers")) return Response.json(papers);
        if (url.includes("/models?")) return Response.json(models);
        if (url.includes("/datasets?")) return Response.json(datasets);
        return new Response("not found", { status: 404 });
      }),
    );

    const items = await new HuggingFaceAdapter().fetchItems({
      source: makeSource({ key: "huggingface", source_type: "api" }),
      limit: 9,
    });

    expect(items.map((item) => item.contentType).sort()).toEqual(["datasets", "models", "papers"]);
    const model = items.find((item) => item.externalId === "model:example/tiny-reasoner");
    expect(model?.summary).toContain("250,000 downloads");
    expect(model?.metadata?.likes).toBe(980);
    const paper = items.find((item) => item.externalId === "paper:2612.09999");
    expect(paper?.author).toBe("Test Author");
    expect(paper?.organization).toBe("Example Lab");
    const dataset = items.find((item) => item.externalId === "dataset:example/agent-traces");
    expect(dataset?.summary).toContain("agent trajectories");
  });

  it("fails only when every endpoint fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("server error", { status: 500 })),
    );
    await expect(
      new HuggingFaceAdapter().fetchItems({
        source: makeSource({ key: "huggingface", source_type: "api" }),
        limit: 9,
      }),
    ).rejects.toThrow(/no usable items/i);
  });
});
