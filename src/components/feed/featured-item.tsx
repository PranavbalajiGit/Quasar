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

export function FeaturedItem({ item }: { item: FeedItemType }) {
  const { read, bookmarked, toggleRead, toggleBookmark, markRead } = useItemState({
    itemId: item.id,
    initialRead: item.is_read === 1,
    initialBookmarked: item.is_bookmarked === 1,
  });
  const isSeed = item.metadata?.seed === true;

  return (
    <article
      className="relative overflow-hidden border-b border-line bg-surface/55"
      data-read={read}
    >
      <div className="absolute inset-x-0 top-0 h-[2px]" style={{ background: typeColor(item.content_type) }} />
      <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1.35fr_1fr] lg:gap-10 lg:p-8">
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="rule-label !text-ink-2">Lead story</span>
            <MetaDot />
            <TypeBadge type={item.content_type} />
            <MetaDot />
            <span className="inline-flex items-center gap-1.5">
              <SourceMark sourceKey={item.source_key} sourceName={item.source_name} size="sm" />
              <span className="text-[12px] font-medium text-ink-2">{item.source_name}</span>
            </span>
            <MetaDot />
            <RelativeTime iso={item.published_at} />
            {isSeed && <span className="tag border-dashed !py-0 !text-[10px]">Sample</span>}
          </div>

          <h2 className="display text-[29px] leading-[1.08] font-semibold tracking-[-0.03em] text-balance sm:text-[36px] lg:text-[40px]">
            <Link
              href={`/items/${item.id}`}
              className="transition-colors hover:text-accent focus-visible:outline-offset-4"
            >
              {item.title}
            </Link>
          </h2>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link href={`/items/${item.id}`} className="btn btn-primary">
              Open brief
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
            <a
              href={item.original_url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline"
              onClick={markRead}
            >
              Read original
              <ArrowUpRight className="size-3.5" aria-hidden />
            </a>
            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                className="icon-btn"
                aria-pressed={bookmarked}
                aria-label={bookmarked ? "Remove bookmark" : "Bookmark this item"}
                onClick={toggleBookmark}
              >
                <Bookmark className="size-[18px]" fill={bookmarked ? "currentColor" : "none"} aria-hidden />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-pressed={read}
                aria-label={read ? "Mark as unread" : "Mark as read"}
                onClick={toggleRead}
              >
                {read ? <CheckCircle2 className="size-[18px]" aria-hidden /> : <Circle className="size-[18px]" aria-hidden />}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-6 border-line lg:border-l lg:pl-8">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="rule-label">The summary</span>
              <RelevanceMeter score={item.relevance_score} showLabel />
            </div>
            <p className="text-[15px] leading-[1.7] text-ink-2">{item.summary}</p>
          </div>
          <div>
            <div className="mb-2.5 flex items-center gap-2">
              <span className="rule-label">Filed under</span>
              <span className="h-px flex-1 bg-line" aria-hidden />
            </div>
            <TopicTags topics={item.topics} limit={4} />
          </div>
        </div>
      </div>
    </article>
  );
}
