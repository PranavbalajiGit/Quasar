import { PageHeader, StatStrip } from "@/components/app/page-header";
import { EmptyState } from "@/components/feed/empty-state";
import { FeedStream } from "@/components/feed/feed-stream";
import { FilterBar } from "@/components/feed/filter-bar";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import {
  filtersToQuery,
  getFeed,
  getFeedStats,
  getPreferences,
  parseFeedFilters,
} from "@/lib/feed";
import { formatRelative } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata = { title: "Bookmarks" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function BookmarksPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const params = await searchParams;
  const db = getDb();
  const prefs = getPreferences(db, user.id);
  const filters = parseFeedFilters(params);
  filters.bookmarkedOnly = true;
  if (!params.sort) filters.sort = "latest";

  const result = getFeed(db, user.id, filters);
  const stats = getFeedStats(db, user.id);
  const hasFilters =
    filters.types.length > 0 ||
    filters.topicSlugs.length > 0 ||
    filters.sourceKeys.length > 0 ||
    filters.dateRange !== "all" ||
    filters.readState !== "all" ||
    filters.minRelevance > 0 ||
    Boolean(filters.query);

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
      <PageHeader
        kicker="Saved"
        title="Bookmarks"
        description="Your private reading list. Bookmarked items stay here across sessions and are never shared."
        meta={
          <>
            <span className="mono text-[11px] text-muted">
              <span className="font-medium text-ink-2">{stats.bookmarks}</span> saved
            </span>
            {prefs.default_sort === "top" && (
              <>
                <span className="text-line-strong" aria-hidden>
                  ·
                </span>
                <span className="mono text-[11px] text-muted">your default sort is top signal</span>
              </>
            )}
            {stats.lastRefresh && (
              <>
                <span className="text-line-strong" aria-hidden>
                  ·
                </span>
                <span className="mono text-[11px] text-muted">synced {formatRelative(stats.lastRefresh)}</span>
              </>
            )}
          </>
        }
      />

      <StatStrip
        className="mb-5"
        items={[
          { label: "In this view", value: result.total },
          { label: "All bookmarks", value: stats.bookmarks },
          { label: "Unread desk", value: stats.unread },
          { label: "Items indexed", value: stats.totalItems },
        ]}
      />

      <div className="mb-5">
        <FilterBar topics={stats.topics} sources={stats.sources} />
      </div>

      {result.items.length === 0 ? (
        <EmptyState
          title={hasFilters ? "No bookmarks match those filters" : "Nothing saved yet"}
          description={
            hasFilters
              ? "Remove a filter or search term to see the rest of your reading list."
              : "Use the bookmark control on any feed item to build a private reading list."
          }
          actionHref={hasFilters ? "/bookmarks" : "/feed"}
          actionLabel={hasFilters ? "Clear filters" : "Browse the feed"}
        />
      ) : (
        <FeedStream initial={result} query={filtersToQuery({ ...filters, page: 1 })} />
      )}
    </div>
  );
}
