import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-accent text-accent-ink",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="size-[18px]" fill="none">
        <path d="M5.5 18.5v-13h4.2l4.6 6.2V5.5h4.2v13h-4.1l-4.7-6.3v6.3H5.5Z" fill="currentColor" />
        <path d="M3 21.5h18" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity=".55" />
      </svg>
    </span>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <BrandMark />
      <span className="flex flex-col leading-none">
        <span className="wordmark text-[23px] text-ink">Quasar</span>
        {!compact && (
          <span className="mt-1 text-[9.5px] font-medium tracking-[0.14em] text-muted uppercase">
            AI intelligence
          </span>
        )}
      </span>
    </span>
  );
}
