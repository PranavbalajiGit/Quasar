import Link from "next/link";
import {
  Boxes,
  Database,
  FileText,
  Github,
  Newspaper,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { formatRelative } from "@/lib/utils";
import type { ContentType, Topic } from "@/types";

export const TYPE_META: Record<ContentType, { label: string; icon: LucideIcon; varName: string }> = {
  news: { label: "News", icon: Newspaper, varName: "--type-news" },
  papers: { label: "Paper", icon: FileText, varName: "--type-papers" },
  models: { label: "Model", icon: Boxes, varName: "--type-models" },
  repositories: { label: "Repository", icon: Github, varName: "--type-repositories" },
  datasets: { label: "Dataset", icon: Database, varName: "--type-datasets" },
  tools: { label: "Tool", icon: Wrench, varName: "--type-tools" },
};

export function typeColor(type: ContentType): string {
  return `var(${TYPE_META[type].varName})`;
}

export function TypeBadge({ type, className = "" }: { type: ContentType; className?: string }) {
  const meta = TYPE_META[type];
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold ${className}`}
      style={{ color: typeColor(type) }}
    >
      <Icon className="size-3.5" strokeWidth={1.9} aria-hidden />
      {meta.label}
    </span>
  );
}

const SOURCE_CODES: Record<string, string> = {
  arxiv: "ar",
  huggingface: "hf",
  github: "gh",
  "tldr-ai": "tl",
  "openai-blog": "oa",
  "deepmind-blog": "dm",
  "huggingface-blog": "hb",
};

export function sourceCode(key: string | null | undefined, name?: string | null): string {
  if (key && SOURCE_CODES[key]) return SOURCE_CODES[key];
  const source = name || key || "??";
  return source
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toLowerCase();
}

export function SourceMark({
  sourceKey,
  sourceName,
  size = "md",
}: {
  sourceKey: string | null | undefined;
  sourceName?: string | null;
  size?: "sm" | "md";
}) {
  const code = sourceCode(sourceKey, sourceName);
  return (
    <span
      className={`inline-flex items-center justify-center rounded-[5px] border border-line-strong bg-surface-2 font-display text-[10px] font-bold tracking-tight text-ink-2 ${
        size === "sm" ? "size-5 text-[9px]" : "size-6"
      }`}
      title={sourceName ?? sourceKey ?? "Unknown source"}
      aria-hidden
    >
      {code}
    </span>
  );
}

export function MetaDot() {
  return <span className="text-line-strong" aria-hidden>·</span>;
}

export function RelativeTime({ iso, className = "" }: { iso: string; className?: string }) {
  return (
    <time
      dateTime={iso}
      title={new Date(iso).toLocaleString()}
      className={`mono text-[11px] text-muted ${className}`}
      suppressHydrationWarning
    >
      {formatRelative(iso)}
    </time>
  );
}

export function TopicTags({
  topics,
  limit = 3,
  className = "",
}: {
  topics: Topic[];
  limit?: number;
  className?: string;
}) {
  if (topics.length === 0) return null;
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {topics.slice(0, limit).map((topic) => (
        <Link key={topic.id} href={`/feed?topic=${encodeURIComponent(topic.slug)}`} className="tag">
          <span className="text-line-strong" aria-hidden>
            #
          </span>
          {topic.name}
        </Link>
      ))}
    </div>
  );
}

export function RelevanceMeter({ score, showLabel = false }: { score: number; showLabel?: boolean }) {
  const level = score >= 75 ? 5 : score >= 60 ? 4 : score >= 45 ? 3 : score >= 30 ? 2 : 1;
  return (
    <span
      className="inline-flex items-center gap-1.5"
      role="img"
      title={`Relevance score ${Math.round(score)} of 100`}
      aria-label={`Relevance ${level} of 5`}
    >
      <span className="flex items-end gap-[2px]" aria-hidden>
        {[1, 2, 3, 4, 5].map((bar) => (
          <span
            key={bar}
            className="w-[2px] rounded-full"
            style={{
              height: `${4 + bar * 2}px`,
              background: bar <= level ? "var(--signal)" : "var(--line-strong)",
              opacity: bar <= level ? 1 : 0.55,
            }}
          />
        ))}
      </span>
      {showLabel && <span className="mono text-[10px] text-muted">{Math.round(score)}</span>}
    </span>
  );
}
