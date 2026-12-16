import { describe, expect, it } from "vitest";
import { scoreItem, RANKING_WEIGHTS } from "@/lib/ranking";

const now = new Date("2026-12-13T12:00:00Z").getTime();

describe("scoreItem", () => {
  it("ranks fresh items above older items", () => {
    const fresh = scoreItem({
      publishedAt: "2026-12-13T11:00:00Z",
      contentType: "news",
      sourcePriority: 5,
      summary: "A".repeat(200),
      now,
    });
    const old = scoreItem({
      publishedAt: "2026-11-01T11:00:00Z",
      contentType: "news",
      sourcePriority: 5,
      summary: "A".repeat(200),
      now,
    });
    expect(fresh).toBeGreaterThan(old);
  });

  it("rewards higher source priority (lower numeric rank)", () => {
    const high = scoreItem({
      publishedAt: "2026-12-13T10:00:00Z",
      contentType: "papers",
      sourcePriority: 1,
      now,
    });
    const low = scoreItem({
      publishedAt: "2026-12-13T10:00:00Z",
      contentType: "papers",
      sourcePriority: 10,
      now,
    });
    expect(high - low).toBeCloseTo(RANKING_WEIGHTS.sourcePriorityMax, 5);
  });

  it("rewards engagement but caps it", () => {
    const quiet = scoreItem({
      publishedAt: "2026-12-13T10:00:00Z",
      contentType: "repositories",
      sourcePriority: 5,
      metadata: { stars: 0, downloads: 0 },
      now,
    });
    const popular = scoreItem({
      publishedAt: "2026-12-13T10:00:00Z",
      contentType: "repositories",
      sourcePriority: 5,
      metadata: { stars: 100_000, downloads: 1_000_000 },
      now,
    });
    const absurd = scoreItem({
      publishedAt: "2026-12-13T10:00:00Z",
      contentType: "repositories",
      sourcePriority: 5,
      metadata: { stars: 10_000_000_000, downloads: 10_000_000_000 },
      now,
    });
    expect(popular).toBeGreaterThan(quiet);
    expect(absurd - quiet).toBeLessThanOrEqual(RANKING_WEIGHTS.engagementMax);
  });

  it("adds release and relevance hints and always clamps to 0–100", () => {
    const hinted = scoreItem({
      publishedAt: "2026-12-13T11:30:00Z",
      contentType: "models",
      sourcePriority: 10,
      summary: "Introducing an open-source model release with state-of-the-art benchmark results.",
      metadata: { stars: 50_000 },
      relevanceHint: 20,
      now,
    });
    expect(hinted).toBeGreaterThan(60);
    expect(hinted).toBeLessThanOrEqual(100);
    expect(hinted).toBeGreaterThanOrEqual(0);
  });

  it("treats invalid dates as old without throwing", () => {
    const score = scoreItem({
      publishedAt: "not-a-date",
      contentType: "news",
      sourcePriority: 5,
      now,
    });
    expect(Number.isFinite(score)).toBe(true);
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });
});
