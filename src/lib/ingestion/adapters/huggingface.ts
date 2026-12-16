import type { NormalizedItem } from "@/types";
import { truncate } from "@/lib/utils";
import { AdapterError, type AdapterContext, type SourceAdapter } from "../base";
import { fetchJson } from "../http";
import { normalizeItem } from "../normalize";

interface HfPaper {
  paper: {
    id: string;
    title: string;
    summary: string;
    publishedAt: string;
    authors?: { name?: string }[];
    upvotes?: number;
    githubRepo?: string;
    githubStars?: number;
    projectPage?: string;
    organization?: { name?: string } | null;
  };
  thumbnail?: string;
  numComments?: number;
}

interface HfModel {
  id: string;
  likes?: number;
  downloads?: number;
  trendingScore?: number;
  pipeline_tag?: string;
  tags?: string[];
  createdAt?: string;
  modelId?: string;
}

interface HfDataset {
  id: string;
  author?: string;
  likes?: number;
  downloads?: number;
  trendingScore?: number;
  description?: string;
  tags?: string[];
  lastModified?: string;
}

/** Hugging Face public API — https://huggingface.co/docs/api-inference */
export class HuggingFaceAdapter implements SourceAdapter {
  key = "huggingface";

  async fetchItems({ limit }: AdapterContext): Promise<NormalizedItem[]> {
    const headers: Record<string, string> = {};
    if (process.env.HUGGINGFACE_TOKEN) headers.Authorization = `Bearer ${process.env.HUGGINGFACE_TOKEN}`;
    const base = "https://huggingface.co/api";
    const paperLimit = Math.min(25, limit);
    const modelLimit = Math.min(15, Math.max(5, Math.floor(limit / 2)));
    const datasetLimit = Math.min(10, Math.max(3, Math.floor(limit / 3)));

    const [papers, models, datasets] = await Promise.allSettled([
      fetchJson<HfPaper[]>(`${base}/daily_papers?limit=${paperLimit}`, { headers, timeoutMs: 15_000 }),
      fetchJson<HfModel[]>(`${base}/models?sort=trendingScore&direction=-1&limit=${modelLimit}`, { headers, timeoutMs: 15_000 }),
      fetchJson<HfDataset[]>(`${base}/datasets?sort=trendingScore&direction=-1&limit=${datasetLimit}`, { headers, timeoutMs: 15_000 }),
    ]);

    const items: NormalizedItem[] = [];

    if (papers.status === "fulfilled") {
      for (const entry of papers.value.slice(0, paperLimit)) {
        const paper = entry.paper;
        if (!paper?.id || !paper.title) continue;
        const authors = (paper.authors ?? []).map((author) => author.name).filter((name): name is string => Boolean(name));
        items.push(
          normalizeItem({
            sourceKey: this.key,
            externalId: `paper:${paper.id}`,
            url: `https://huggingface.co/papers/${paper.id}`,
            title: paper.title,
            summary: paper.summary,
            excerpt: paper.summary,
            contentType: "papers",
            author: authors.slice(0, 4).join(", ") || null,
            organization: paper.organization?.name ?? "Hugging Face",
            imageUrl: entry.thumbnail ?? null,
            publishedAt: paper.publishedAt,
            metadata: {
              arxivId: paper.id,
              upvotes: paper.upvotes ?? 0,
              comments: entry.numComments ?? 0,
              githubRepo: paper.githubRepo ?? null,
              githubStars: paper.githubStars ?? 0,
              projectPage: paper.projectPage ?? null,
              authors,
              excerpt: truncate(paper.summary, 900),
            },
          }),
        );
      }
    }

    if (models.status === "fulfilled") {
      for (const model of models.value.slice(0, modelLimit)) {
        const id = model.id || model.modelId;
        if (!id) continue;
        const org = id.split("/")[0];
        const tags = (model.tags ?? []).filter((tag) => !tag.includes(":") && tag.length < 40);
        const pipeline = model.pipeline_tag?.replace(/-/g, " ") ?? "general";
        items.push(
          normalizeItem({
            sourceKey: this.key,
            externalId: `model:${id}`,
            url: `https://huggingface.co/${id}`,
            title: id,
            summary: `Trending ${pipeline} model from ${org}, with ${(model.likes ?? 0).toLocaleString("en")} likes and ${(model.downloads ?? 0).toLocaleString("en")} downloads this month. Tags include ${tags.slice(0, 4).join(", ") || pipeline}.`,
            contentType: "models",
            author: org,
            organization: org,
            publishedAt: model.createdAt,
            topicHints: [...tags, "open-source", "models"],
            metadata: {
              likes: model.likes ?? 0,
              downloads: model.downloads ?? 0,
              trendingScore: model.trendingScore ?? 0,
              pipelineTag: model.pipeline_tag ?? null,
              tags,
            },
          }),
        );
      }
    }

    if (datasets.status === "fulfilled") {
      for (const dataset of datasets.value.slice(0, datasetLimit)) {
        if (!dataset.id) continue;
        const description = truncate(dataset.description ?? "", 380);
        const tags = (dataset.tags ?? []).filter((tag) => !tag.includes(":") && tag.length < 40);
        items.push(
          normalizeItem({
            sourceKey: this.key,
            externalId: `dataset:${dataset.id}`,
            url: `https://huggingface.co/datasets/${dataset.id}`,
            title: dataset.id,
            summary:
              description ||
              `Trending dataset from ${dataset.author ?? "the Hugging Face community"} with ${(dataset.likes ?? 0).toLocaleString("en")} likes and ${(dataset.downloads ?? 0).toLocaleString("en")} downloads. Tagged ${tags.slice(0, 4).join(", ") || "for AI training"}.`,
            excerpt: dataset.description,
            contentType: "datasets",
            author: dataset.author ?? null,
            organization: dataset.author ?? null,
            publishedAt: dataset.lastModified,
            topicHints: [...tags, "datasets"],
            metadata: {
              likes: dataset.likes ?? 0,
              downloads: dataset.downloads ?? 0,
              trendingScore: dataset.trendingScore ?? 0,
              tags,
            },
          }),
        );
      }
    }

    if (items.length === 0) throw new AdapterError("Hugging Face returned no usable items");
    return items;
  }
}
