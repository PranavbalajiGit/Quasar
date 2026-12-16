import type { NormalizedItem } from "@/types";
import { truncate } from "@/lib/utils";
import { AdapterError, type AdapterContext, type SourceAdapter } from "../base";
import { fetchJson } from "../http";
import { normalizeItem } from "../normalize";

interface GitHubRepo {
  id: number;
  full_name: string;
  html_url: string;
  description: string | null;
  created_at: string;
  pushed_at: string;
  stargazers_count: number;
  forks_count: number;
  language: string | null;
  topics?: string[];
  license?: { spdx_id?: string | null } | null;
  owner?: { login?: string; type?: string };
  open_issues_count?: number;
  archived?: boolean;
}

interface GitHubRelease {
  id: number;
  tag_name: string;
  name: string | null;
  body: string | null;
  html_url: string;
  published_at: string | null;
  created_at: string;
  prerelease: boolean;
}

interface SearchResponse {
  total_count: number;
  items: GitHubRepo[];
}

/** GitHub REST API — https://docs.github.com/en/rest */
export class GitHubAdapter implements SourceAdapter {
  key = "github";

  async fetchItems({ limit }: AdapterContext): Promise<NormalizedItem[]> {
    const since = new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10);
    const pages = Math.min(2, Math.max(1, Math.ceil(limit / 15)));
    const queries = ["topic:llm", "topic:machine-learning"];
    const headers: Record<string, string> = {};
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

    const results = await Promise.allSettled(
      queries.map(async (topic, index) => {
        const q = encodeURIComponent(`${topic} stars:>150 pushed:>${since}`);
        const url = `https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=${Math.min(15, limit)}&page=${index % pages + 1}`;
        return fetchJson<SearchResponse>(url, {
          headers: { ...headers, Accept: "application/vnd.github+json" },
          timeoutMs: 15_000,
          retries: 1,
        });
      }),
    );

    const repos = new Map<number, GitHubRepo>();
    for (const result of results) {
      if (result.status !== "fulfilled") continue;
      for (const repo of result.value.items ?? []) {
        if (!repo.archived) repos.set(repo.id, repo);
      }
    }
    if (repos.size === 0) throw new AdapterError("GitHub returned no repositories");

    const selected = [...repos.values()].slice(0, limit);
    const items: NormalizedItem[] = selected.map((repo) => {
      const topics = (repo.topics ?? []).filter((topic) => topic.length < 40);
      const summary = [
        repo.description?.trim() || `${repo.full_name} is an active open-source AI repository.`,
        `Trending with ${repo.stargazers_count.toLocaleString("en")} stars and ${repo.forks_count.toLocaleString("en")} forks${repo.language ? `; primarily ${repo.language}` : ""}.`,
      ].join(" ");

      return normalizeItem({
        sourceKey: this.key,
        externalId: String(repo.id),
        url: repo.html_url,
        title: repo.full_name,
        summary,
        excerpt: repo.description,
        contentType: "repositories",
        author: repo.owner?.login ?? null,
        organization: repo.owner?.login ?? null,
        publishedAt: repo.pushed_at || repo.created_at,
        topicHints: topics,
        metadata: {
          stars: repo.stargazers_count,
          forks: repo.forks_count,
          language: repo.language,
          topics,
          license: repo.license?.spdx_id ?? null,
          openIssues: repo.open_issues_count ?? 0,
          repoUrl: repo.html_url,
          excerpt: repo.description,
        },
      });
    });

    // Best effort: attach the newest release for the two hottest repositories.
    for (const repo of selected.slice(0, process.env.GITHUB_TOKEN ? 3 : 1)) {
      try {
        const releaseUrl = `https://api.github.com/repos/${repo.full_name}/releases?per_page=1`;
        const releases = await fetchJson<GitHubRelease[]>(releaseUrl, {
          headers: { ...headers, Accept: "application/vnd.github+json" },
          timeoutMs: 10_000,
          retries: 0,
        });
        const release = releases[0];
        if (!release) continue;
        const body = truncate(release.body?.replace(/\r/g, "") ?? "", 500);
        items.push(
          normalizeItem({
            sourceKey: this.key,
            externalId: `release:${release.id}`,
            url: release.html_url,
            title: `${repo.full_name} ${release.name || release.tag_name}`,
            summary: body || `New ${release.prerelease ? "pre-release" : "release"} ${release.tag_name} for ${repo.full_name}.`,
            excerpt: release.body,
            contentType: "repositories",
            author: repo.owner?.login ?? null,
            organization: repo.owner?.login ?? null,
            publishedAt: release.published_at ?? release.created_at,
            topicHints: repo.topics ?? [],
            metadata: {
              kind: "release",
              repo: repo.full_name,
              tag: release.tag_name,
              prerelease: release.prerelease,
              stars: repo.stargazers_count,
              excerpt: body,
            },
          }),
        );
      } catch {
        // A missing release must not fail repository ingestion.
      }
    }

    return items;
  }
}
