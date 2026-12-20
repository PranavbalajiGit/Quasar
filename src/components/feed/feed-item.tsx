"use client";

import Link from "next/link";
import { ArrowUpRight, Bookmark, CheckCircle2, Circle } from "lucide-react";
import type { FeedItem as FeedItemType } from "@/types";
import {
  MetaDot,
  RelativeTime,
  RelevanceMeter,
  SourceMark,
  TopicTags,
  TypeBadge,
  typeColor,
} from "@/components/content-meta";
import { useItemState } from "./use-item-state";

export function FeedItem({ item, index = 0 }: { item: FeedItemType; index?: number }) {
  const { read, bookmarked, toggleRead, toggleBookmark, markRead } = useItemState({
    itemId: item.id,
    initialRead: item.is_read === 1,
    initialBookmarked: item.is_bookmarked === 1,
  });
  const isSeed = item.metadata?.seed === true;

  return (
    <article
      className="feed-row animate-rise"
      data-read={read}
      style={
        {
          "--tick": typeColor(item.content_type),
          animationDelay: `${Math.min(index, 8) * 28}ms`,
        } as React.CSSProperties
      }
    >
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <TypeBadge type={item.content_type} />
          <MetaDot />
          <span className="inline-flex items-center gap-1.5">
            <SourceMark sourceKey={item.source_key} sourceName={item.source_name} size="sm" />
            <span className="text-[12px] font-medium text-ink-2">{item.source_name ?? "Quasar"}</span>
          </span>
          <MetaDot />
          <RelativeTime iso={item.published_at} />
          {!read && (
            <span
              className="ml-0.5 size-1.5 rounded-full bg-accent"
              role="img"
              title="Unread"
              aria-label="Unread"
            />
          )}
          {isSeed && (
            <span
              className="tag border-dashed !py-0 !text-[10px]"
              title="Development sample item. Trigger ingestion in Admin for live content."
            >
              Sample
            </span>
          )}
          <span className="ml-auto hidden sm:inline-flex">
            <RelevanceMeter score={item.relevance_score} />
          </span>
        </div>

        <h3 className="feed-title">
          <Link href={`/items/${item.id}`} className="focus-visible:outline-offset-4">
            {item.title}
          </Link>
        </h3>

        <p className="feed-summary mt-2">{item.summary}</p>

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <TopicTags topics={item.topics} limit={3} />
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="icon-btn"
              aria-pressed={bookmarked}
              aria-label={bookmarked ? "Remove bookmark" : "Bookmark this item"}
              title={bookmarked ? "Remove bookmark" : "Bookmark"}
              onClick={toggleBookmark}
            >
              <Bookmark className="size-4" fill={bookmarked ? "currentColor" : "none"} aria-hidden />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-pressed={read}
              aria-label={read ? "Mark as unread" : "Mark as read"}
              title={read ? "Mark unread" : "Mark read"}
              onClick={toggleRead}
            >
              {read ? (
                <CheckCircle2 className="size-4" aria-hidden />
              ) : (
                <Circle className="size-4" aria-hidden />
              )}
            </button>
            <a
              href={item.original_url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost ml-1 !h-8 !min-h-8 !px-2 text-[12px]"
              onClick={markRead}
              title="Open the original source in a new tab"
            >
              Read original
              <ArrowUpRight className="size-3.5" aria-hidden />
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}
