"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-12">
      <div className="w-full max-w-[460px]">
        <p className="rule-label">Something broke</p>
        <h1 className="display mt-2 text-[32px] leading-[1.06] font-semibold tracking-[-0.035em]">
          The desk hit a snag
        </h1>
        <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
          The page could not finish rendering. Your bookmarks and read state are safe. Try the action again,
          or return to the feed.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary" onClick={reset}>
            <RefreshCw className="size-3.5" aria-hidden />
            Try again
          </button>
          <Link href="/feed" className="btn btn-outline">
            Back to feed
          </Link>
        </div>
        {error.digest && (
          <p className="mono mt-5 rounded-[6px] border border-line bg-surface px-3 py-2 text-[10.5px] text-muted">
            <AlertTriangle className="mr-1 inline size-3" aria-hidden />
            Reference {error.digest}
          </p>
        )}
      </div>
    </main>
  );
}
