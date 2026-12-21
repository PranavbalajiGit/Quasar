"use client";

import { Bookmark, Check, CheckCircle2, Circle, Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import { useItemState } from "@/components/feed/use-item-state";

export function ItemActions({
  itemId,
  initialRead,
  initialBookmarked,
  originalUrl,
  canonicalUrl,
}: {
  itemId: string;
  initialRead: boolean;
  initialBookmarked: boolean;
  originalUrl: string;
  canonicalUrl: string;
}) {
  const { read, bookmarked, toggleRead, toggleBookmark, markRead } = useItemState({
    itemId,
    initialRead,
    initialBookmarked,
  });
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      setCopied(true);
      toast.success("Canonical link copied");
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy the link.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={originalUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-primary"
        onClick={markRead}
      >
        Read original
        <ExternalLink className="size-3.5" aria-hidden />
      </a>
      <button type="button" className="btn btn-outline" onClick={toggleBookmark} aria-pressed={bookmarked}>
        <Bookmark className="size-3.5" fill={bookmarked ? "currentColor" : "none"} aria-hidden />
        {bookmarked ? "Saved" : "Bookmark"}
      </button>
      <button type="button" className="btn btn-outline" onClick={toggleRead} aria-pressed={read}>
        {read ? (
          <CheckCircle2 className="size-3.5" aria-hidden />
        ) : (
          <Circle className="size-3.5" aria-hidden />
        )}
        {read ? "Mark unread" : "Mark read"}
      </button>
      <button type="button" className="btn btn-ghost" onClick={copyLink}>
        {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}
