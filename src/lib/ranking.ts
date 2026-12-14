import type { ContentType } from "@/types";

export const RANKING_WEIGHTS = {
  recencyMax: 38,
  recencyHalfLifeHours: 48,
  sourcePriorityMax: 10,
  contentType: {
    news: 9,
    papers: 7,
    models: 9,
    repositories: 7,
    datasets: 5,
    tools: 6,
  } satisfies Record<ContentType, number>,
  engagementMax: 18,
  summaryMax: 6,
  releaseSignal: 8,
  relevanceHintMax: 20,
} as const;

export interface RankingInput {
  publishedAt: string | Date;
  contentType: ContentType;
  sourcePriority: number;
  summary?: string;
  metadata?: Record<string, unknown>;
  relevanceHint?: number;
  now?: number;
}

function engagementSignal(metadata: Record<string, unknown>): number {
  const stars = Number(metadata.stars ?? metadata.likes ?? metadata.upvotes ?? 0);
  const downloads = Number(metadata.downloads ?? 0);
  const raw = Math.log10(Math.max(stars, 1)) * 4 + Math.log10(Math.max(downloads, 1)) * 1.5;
  return Math.min(RANKING_WEIGHTS.engagementMax, Math.max(0, raw));
}

function hasReleaseSignal(text: string): boolean {
  return /\b(release|released|launch|launched|introducing|announc|open[- ]source|benchmark|technical report|state[- ]of[- ]the[- ]art|sota)\b/i.test(
    text,
  );
}

/**
 * Transparent baseline relevance. No black box: every term is visible here and
 * can be tuned. Popularity is only a small part of the score.
 */
export function scoreItem(input: RankingInput): number {
  const now = input.now ?? Date.now();
  const published = new Date(input.publishedAt).getTime();
  const ageHours = Number.isNaN(published) ? 24 * 30 : Math.max(0, (now - published) / 3_600_000);
  const recency =
    RANKING_WEIGHTS.recencyMax * Math.pow(0.5, ageHours / RANKING_WEIGHTS.recencyHalfLifeHours);
  const priority =
    ((Math.min(10, Math.max(1, input.sourcePriority)) - 1) / 9) *
    -RANKING_WEIGHTS.sourcePriorityMax +
    RANKING_WEIGHTS.sourcePriorityMax;
  const type = RANKING_WEIGHTS.contentType[input.contentType] ?? 5;
  const engagement = engagementSignal(input.metadata ?? {});
  const summaryLength = (input.summary ?? "").trim().length;
  const summary = summaryLength > 160 ? RANKING_WEIGHTS.summaryMax : summaryLength > 60 ? 3 : 0;
  const release = hasReleaseSignal(`${input.summary ?? ""}`) ? RANKING_WEIGHTS.releaseSignal : 0;
  const hint = Math.min(RANKING_WEIGHTS.relevanceHintMax, Math.max(0, input.relevanceHint ?? 0));

  const score = recency + priority + type + engagement + summary + release + hint;
  return Math.round(Math.min(100, Math.max(0, score)) * 10) / 10;
}
