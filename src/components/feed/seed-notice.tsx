import Link from "next/link";
import { FlaskConical } from "lucide-react";

export function SeedNotice({ count, isAdmin }: { count: number; isAdmin: boolean }) {
  if (count <= 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[var(--radius-sm)] border border-dashed border-line-strong bg-surface/60 px-3.5 py-2.5 text-[12px] text-muted">
      <FlaskConical className="size-3.5 shrink-0 text-signal" aria-hidden />
      <span>
        <span className="font-medium text-ink-2">{count} sample items</span> are included so the feed is
        readable out of the box. They are clearly marked and separate from live content.
      </span>
      {isAdmin ? (
        <Link href="/admin" className="link-underline font-medium text-accent">
          Run live ingestion
        </Link>
      ) : (
        <span>An admin can replace them with live ingestion.</span>
      )}
    </div>
  );
}
