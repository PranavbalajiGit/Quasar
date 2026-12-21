"use client";

import { useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import type { FeedResult } from "@/types";
import { FeaturedItem } from "./featured-item";
import { FeedItem } from "./feed-item";

export function FeedStream({
  initial,
  query,
  featureFirst = false,
}: {
  initial: FeedResult;
  query: string;
  featureFirst?: boolean;
}) {
  const [items, setItems] = useState(initial.items);
  const [total, setTotal] = useState(initial.total);
  const [page, setPage] = useState(initial.page);
  const [hasMore, setHasMore] = useState(initial.hasMore);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadMore() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams(query);
      params.set("page", String(page + 1));
      const response = await fetch(`/api/feed?${params.toString()}`, {
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "Could not load more items.");
      }
      const data = (await response.json()) as FeedResult & { ok: boolean };
      setItems((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...data.items.filter((item) => !seen.has(item.id))];
      });
      setTotal(data.total);
      setPage(data.page);
      setHasMore(data.hasMore);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load more items.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2 className="sr-only">Feed results</h2>
      <div className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-surface">
        {items.map((item, index) =>
          featureFirst && index === 0 ? (
            <FeaturedItem key={item.id} item={item} />
          ) : (
            <FeedItem key={item.id} item={item} index={index} />
          ),
        )}
        {items.length === 0 && (
          <div className="p-10 text-center text-sm text-muted">No items to display.</div>
        )}
      </div>

      <div className="mt-6 flex flex-col items-center gap-3">
        {error && (
          <p className="flex items-center gap-2 text-[13px] text-danger" role="alert">
            {error}
          </p>
        )}
        {hasMore ? (
          <button type="button" className="btn btn-outline min-w-[160px]" onClick={loadMore} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Loading…
              </>
            ) : (
              <>Load more</>
            )}
          </button>
        ) : (
          items.length > 0 && (
            <p className="mono text-[11px] text-muted">
              End of feed · {total} {total === 1 ? "item" : "items"}
            </p>
          )
        )}
        {hasMore && (
          <p className="mono text-[11px] text-muted">
            Showing {items.length} of {total}
          </p>
        )}
        {error && (
          <button type="button" className="btn btn-ghost" onClick={loadMore}>
            <RefreshCw className="size-3.5" aria-hidden /> Retry
          </button>
        )}
      </div>
    </div>
  );
}
