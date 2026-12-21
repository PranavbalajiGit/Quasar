import { cn } from "@/lib/utils";

export function PageHeader({
  kicker,
  title,
  description,
  meta,
  actions,
}: {
  kicker: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="rule-label">{kicker}</p>
        <h1 className="display mt-1.5 text-[32px] leading-[1.05] font-semibold tracking-[-0.035em] text-balance sm:text-[38px]">
          {title}
        </h1>
        {description && (
          <p className="mt-2.5 max-w-[64ch] text-[14px] leading-relaxed text-muted">{description}</p>
        )}
        {meta && <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function StatStrip({
  items,
  className,
}: {
  items: { label: string; value: React.ReactNode; note?: string; tone?: string }[];
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 divide-line overflow-hidden rounded-[var(--radius-md)] border border-line bg-surface sm:grid-cols-4 sm:divide-x",
        className,
      )}
    >
      {items.map((item, index) => (
        <div
          key={item.label}
          className={cn(
            "px-4 py-3",
            index < 2 && "border-b border-line sm:border-b-0",
            index % 2 === 1 && "border-l border-line sm:border-l-0",
          )}
        >
          <dt className="mono text-[9.5px] tracking-[0.1em] text-muted uppercase">{item.label}</dt>
          <dd className="mt-1">
            <span
              className="display block text-[25px] leading-none font-semibold tracking-[-0.03em]"
              style={item.tone ? { color: `var(${item.tone})` } : undefined}
            >
              {item.value}
            </span>
            {item.note && <p className="mt-1 text-[11px] text-muted">{item.note}</p>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
