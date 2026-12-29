import Image from "next/image";
import { ImageIcon } from "lucide-react";
import { cn, initials } from "@/lib/utils";

export function DeveloperPortrait({
  name,
  photoUrl,
  compact = false,
}: {
  name: string;
  photoUrl?: string | null;
  compact?: boolean;
}) {
  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-[var(--radius-sm)] border border-line bg-surface-2">
      {photoUrl ? (
        <Image
          src={photoUrl}
          alt={`Portrait of ${name}`}
          fill
          unoptimized
          sizes={compact ? "160px" : "(max-width: 640px) 90vw, 480px"}
          className="object-cover object-top"
        />
      ) : (
        <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-3 text-center">
          <div className="pointer-events-none absolute inset-0 page-dots opacity-45" aria-hidden />
          <div className="relative flex flex-col items-center">
            <span
              className={cn(
                "flex items-center justify-center rounded-full border border-line-strong bg-surface font-display font-semibold tracking-tight text-accent",
                compact ? "size-11 text-[15px]" : "size-20 text-[26px] sm:size-24 sm:text-[30px]",
              )}
              aria-hidden
            >
              {initials(name)}
            </span>
            <p
              className={cn(
                "mt-3 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/90 font-medium text-ink-2",
                compact ? "px-2 py-0.5 text-[10px]" : "px-3 py-1 text-[11px]",
              )}
            >
              <ImageIcon className="size-3 text-muted" aria-hidden />
              Photo not updated
            </p>
            {!compact && (
              <p className="mono mt-2 text-[9.5px] tracking-[0.12em] text-muted uppercase">
                Portrait placeholder
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
