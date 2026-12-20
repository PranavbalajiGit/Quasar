"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface ItemStateOptions {
  itemId: string;
  initialRead: boolean;
  initialBookmarked: boolean;
}

export function useItemState({ itemId, initialRead, initialBookmarked }: ItemStateOptions) {
  const [read, setRead] = useState(initialRead);
  const [bookmarked, setBookmarked] = useState(initialBookmarked);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const update = useCallback(
    async (payload: { isRead?: boolean; isBookmarked?: boolean }) => {
      const response = await fetch(`/api/items/${itemId}/state`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "Could not update this item.");
      }
    },
    [itemId],
  );

  const toggleRead = useCallback(async () => {
    const next = !read;
    setRead(next);
    try {
      await update({ isRead: next });
      toast.success(next ? "Marked as read" : "Marked as unread");
      startTransition(() => router.refresh());
    } catch (error) {
      setRead(!next);
      toast.error(error instanceof Error ? error.message : "Could not update this item.");
    }
  }, [read, router, update]);

  const toggleBookmark = useCallback(async () => {
    const next = !bookmarked;
    setBookmarked(next);
    try {
      await update({ isBookmarked: next });
      toast.success(next ? "Saved to bookmarks" : "Removed from bookmarks");
      startTransition(() => router.refresh());
    } catch (error) {
      setBookmarked(!next);
      toast.error(error instanceof Error ? error.message : "Could not update this item.");
    }
  }, [bookmarked, router, update]);

  const markRead = useCallback(async () => {
    if (read) return;
    setRead(true);
    try {
      await update({ isRead: true });
      startTransition(() => router.refresh());
    } catch {
      // Opening the original is more important than surfacing this failure.
    }
  }, [read, router, update]);

  return { read, bookmarked, pending, toggleRead, toggleBookmark, markRead };
}
