import Link from "next/link";
import { RadioTower } from "lucide-react";

export function EmptyState({
  title,
  description,
  actionHref,
  actionLabel,
  secondaryHref,
  secondaryLabel,
}: {
  title: string;
  description: string;
  actionHref?: string;
  actionLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-[var(--radius-md)] border border-line bg-surface px-6 py-16 text-center sm:py-20">
      <div className="pointer-events-none absolute inset-0 page-dots opacity-40" aria-hidden />
      <div className="relative mx-auto flex max-w-md flex-col items-center">
        <div className="relative mb-6 flex size-14 items-center justify-center rounded-full border border-line-strong bg-paper">
          <span className="absolute inset-[-8px] rounded-full border border-line opacity-60" aria-hidden />
          <span className="absolute inset-[-16px] rounded-full border border-line opacity-30" aria-hidden />
          <RadioTower className="size-6 text-accent" strokeWidth={1.6} aria-hidden />
        </div>
        <h2 className="display text-[24px] font-semibold tracking-[-0.02em]">{title}</h2>
        <p className="mt-2.5 max-w-sm text-[14px] leading-relaxed text-muted">{description}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {actionHref && actionLabel && (
            <Link href={actionHref} className="btn btn-primary">
              {actionLabel}
            </Link>
          )}
          {secondaryHref && secondaryLabel && (
            <Link href={secondaryHref} className="btn btn-outline">
              {secondaryLabel}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
