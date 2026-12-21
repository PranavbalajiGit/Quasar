import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { PageHeader, StatStrip } from "@/components/app/page-header";
import { EmptyState } from "@/components/feed/empty-state";
import { FeedStream } from "@/components/feed/feed-stream";
import { FilterBar } from "@/components/feed/filter-bar";
import { SeedNotice } from "@/components/feed/seed-notice";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import {
  filtersToQuery,
  getFeed,
  getFeedStats,
  getPreferences,
  parseFeedFilters,
} from "@/lib/feed";
import { CONTENT_TYPE_LABELS } from "@/types";
import { formatRelative } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata = { title: "Feed" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function FeedPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const params = await searchParams;
  const db = getDb();
  const prefs = getPreferences(db, user.id);
  const filters = parseFeedFilters(params);
  if (!params.sort) filters.sort = prefs.default_sort;

  const result = getFeed(db, user.id, filters);
  const stats = getFeedStats(db, user.id);

  const selectedTopic = filters.topicSlugs
    .map((slug) => stats.topics.find((topic) => topic.slug === slug)?.name ?? slug)
    .join(", ");
  const selectedSource = filters.sourceKeys
    .map((key) => stats.sources.find((source) => source.key === key)?.name ?? key)
    .join(", ");

  let kicker = "The feed";
  let title = "All signal";
  let description = "Every paper, model, repository, dataset, tool, and story, ranked for a research desk.";
  if (filters.query) {
    kicker = "Search";
    title = `Results for “${filters.query}”`;
    description = "Full-text search across titles, summaries, authors, organisations, sources, and topics.";
  } else if (filters.types.length === 1) {
    kicker = "Content type";
    title = CONTENT_TYPE_LABELS[filters.types[0]];
    description = `The latest ${CONTENT_TYPE_LABELS[filters.types[0]].toLowerCase()} in the intelligence feed.`;
  } else if (selectedTopic) {
    kicker = "Topic";
    title = selectedTopic;
    description = "Everything filed under this topic, newest or highest-signal first.";
  } else if (selectedSource) {
    kicker = "Source";
    title = selectedSource;
    description = "Items collected directly from this source.";
  } else if (filters.dateRange === "today") {
    kicker = "Today";
    title = "Fresh today";
    description = "Everything collected in the last 24 hours.";
  } else if (filters.dateRange === "7d") {
    kicker = "Last 7 days";
    title = "This week's signal";
    description = "A week of research, releases, repositories, and news.";
  } else if (filters.readState === "unread") {
    kicker = "Unread";
    title = "Still to read";
    description = "Everything you have not marked read yet.";
  }

  const query = filtersToQuery({ ...filters, page: 1 });
  const hasFilters =
    filters.query ||
    filters.types.length > 0 ||
    filters.topicSlugs.length > 0 ||
    filters.sourceKeys.length > 0 ||
    filters.dateRange !== "all" ||
    filters.readState !== "all" ||
    filters.minRelevance > 0;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
      <PageHeader
        kicker={kicker}
        title={title}
        description={description}
        meta={
          <>
            <span className="mono text-[11px] text-muted">
              <span className="font-medium text-ink-2">{result.total}</span>{" "}
              {result.total === 1 ? "item" : "items"}
            </span>
            <span className="text-line-strong" aria-hidden>
              ·
            </span>
            <span className="mono text-[11px] text-muted">
              {stats.lastRefresh ? `synced ${formatRelative(stats.lastRefresh)}` : "sample desk"}
            </span>
            {filters.sort === "top" && (
              <>
                <span className="text-line-strong" aria-hidden>
                  ·
                </span>
                <span className="mono text-[11px] text-accent">ranked by signal</span>
              </>
            )}
          </>
        }
        actions={
          user.role === "admin" ? (
            <Link href="/admin" className="btn btn-outline">
              <RefreshCw className="size-3.5" aria-hidden />
              Ingestion desk
            </Link>
          ) : undefined
        }
      />

      <StatStrip
        className="mb-5"
        items={[
          { label: "In this view", value: result.total },
          { label: "Unread desk", value: stats.unread },
          { label: "Last 24 hours", value: stats.today },
          {
            label: "Sources live",
            value: `${stats.enabledSources}/${stats.totalSources}`,
            note: stats.seedItems > 0 ? `${stats.seedItems} sample items` : undefined,
          },
        ]}
      />

      <div className="mb-4">
        <SeedNotice count={stats.seedItems} isAdmin={user.role === "admin"} />
      </div>

      <div className="mb-5">
        <FilterBar topics={stats.topics} sources={stats.sources} />
      </div>

      {result.items.length === 0 ? (
        <EmptyState
          title={hasFilters ? "No items match those filters" : "The desk is quiet"}
          description={
            hasFilters
              ? "Try removing a filter, widening the date range, or clearing the search."
              : stats.totalItems === 0
                ? "Run ingestion from the admin desk to pull the first live items."
                : "Nothing has arrived yet. The next scheduled pull will fill the desk."
          }
          actionHref={hasFilters ? "/feed" : user.role === "admin" ? "/admin" : undefined}
          actionLabel={hasFilters ? "Clear filters" : user.role === "admin" ? "Open admin desk" : undefined}
          secondaryHref={hasFilters ? undefined : "/bookmarks"}
          secondaryLabel={hasFilters ? undefined : "View bookmarks"}
        />
      ) : (
        <FeedStream
          initial={result}
          query={query}
          featureFirst={
            result.page === 1 &&
            !filters.query &&
            filters.sort === "latest" &&
            filters.types.length === 0 &&
            filters.topicSlugs.length === 0 &&
            filters.sourceKeys.length === 0
          }
        />
      )}
    </div>
  );
}
