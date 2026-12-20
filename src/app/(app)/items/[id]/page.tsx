import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Bookmark, CheckCircle2, Radio } from "lucide-react";
import { ItemActions } from "@/components/item/item-actions";
import {
  MetaDot,
  RelativeTime,
  RelevanceMeter,
  SourceMark,
  TopicTags,
  TypeBadge,
  typeColor,
} from "@/components/content-meta";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getItem, getRelatedItems } from "@/lib/feed";
import { formatDate, formatDateTime, formatRelative } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata = { title: "Brief" };

type PageProps = { params: Promise<{ id: string }> };

function knownFacts(metadata: Record<string, unknown>): { label: string; value: string }[] {
  const facts: { label: string; value: string }[] = [];
  const add = (label: string, value: unknown, format?: (value: number) => string) => {
    if (value === undefined || value === null || value === "") return;
    if (Array.isArray(value)) {
      if (value.length) facts.push({ label, value: value.join(", ") });
      return;
    }
    if (typeof value === "number") {
      facts.push({ label, value: format ? format(value) : new Intl.NumberFormat("en").format(value) });
      return;
    }
    if (typeof value === "string") facts.push({ label, value });
  };

  add("arXiv", metadata.arxivId);
  add("Categories", metadata.categories);
  add("GitHub stars", metadata.stars);
  add("Forks", metadata.forks);
  add("Downloads", metadata.downloads);
  add("Likes", metadata.likes);
  add("Upvotes", metadata.upvotes);
  add("Comments", metadata.comments);
  add("Pipeline", metadata.pipelineTag);
  add("Language", metadata.language);
  add("License", metadata.license);
  add("Release", metadata.tag);
  add("Issue", metadata.issue);
  add("Feed", metadata.feedTitle);
  return facts;
}

export default async function ItemPage({ params }: PageProps) {
  const user = await requireUser();
  const { id } = await params;
  const db = getDb();
  const item = getItem(db, user.id, id);
  if (!item) notFound();

  const related = getRelatedItems(db, user.id, item, 4);
  const isSeed = item.metadata?.seed === true;
  const facts = knownFacts(item.metadata);
  const host = (() => {
    try {
      return new URL(item.original_url).hostname.replace(/^www\./, "");
    } catch {
      return item.original_url;
    }
  })();
  const score = Math.round(item.relevance_score);
  const signalLabel = score >= 75 ? "High signal" : score >= 55 ? "Worth reading" : score >= 35 ? "Context" : "Low signal";
  const summaryLabel =
    item.summary_status === "llm"
      ? "AI-assisted summary"
      : item.summary_status === "excerpt"
        ? "Source excerpt"
        : item.summary_status === "none"
          ? "No summary available"
          : "Source summary";

  return (
    <div className="mx-auto w-full max-w-[1140px] px-4 py-6 sm:px-8 sm:py-8 lg:px-10">
      <Link
        href="/feed"
        className="mb-5 inline-flex items-center gap-1.5 text-[12px] font-medium text-muted transition-colors hover:text-accent"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Back to the feed
      </Link>

      <article>
        <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <TypeBadge type={item.content_type} />
          <MetaDot />
          <span className="inline-flex items-center gap-1.5">
            <SourceMark sourceKey={item.source_key} sourceName={item.source_name} size="sm" />
            <span className="text-[12px] font-medium text-ink-2">{item.source_name ?? "Quasar"}</span>
          </span>
          <MetaDot />
          <RelativeTime iso={item.published_at} />
          {isSeed && <span className="tag border-dashed !py-0 !text-[10px]">Sample</span>}
          {item.is_read === 0 && (
            <span className="ml-1 inline-flex items-center gap-1 text-[11px] font-medium text-accent">
              <span className="size-1.5 rounded-full bg-accent" aria-hidden /> Unread
            </span>
          )}
        </div>

        <h1 className="display max-w-[22ch] text-[34px] leading-[1.04] font-semibold tracking-[-0.04em] text-balance sm:max-w-[28ch] sm:text-[46px]">
          {item.title}
        </h1>

        <div className="mt-5 flex flex-col gap-5 border-y border-line py-4 lg:flex-row lg:items-center lg:justify-between">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11.5px] text-muted">
            <span className="mono">Published {formatDate(item.published_at)}</span>
            <span className="text-line-strong" aria-hidden>·</span>
            <span className="mono">Collected {formatRelative(item.first_seen_at)}</span>
            {item.author && (
              <>
                <span className="text-line-strong" aria-hidden>·</span>
                <span>{item.author}</span>
              </>
            )}
            {item.organization && (
              <>
                <span className="text-line-strong" aria-hidden>·</span>
                <span>{item.organization}</span>
              </>
            )}
          </p>
          <ItemActions
            itemId={item.id}
            initialRead={item.is_read === 1}
            initialBookmarked={item.is_bookmarked === 1}
            originalUrl={item.original_url}
            canonicalUrl={item.canonical_url}
          />
        </div>

        <div className="mt-7 grid gap-8 lg:grid-cols-[minmax(0,1fr)_292px] lg:gap-10">
          <div className="min-w-0">
            <section aria-labelledby="summary-heading">
              <div className="mb-2 flex items-center gap-2">
                <h2 id="summary-heading" className="rule-label !text-ink-2">
                  The brief
                </h2>
                <span className="rounded-full border border-line px-2 py-0.5 text-[10px] text-muted">
                  {summaryLabel}
                </span>
              </div>
              <p className="text-[18px] leading-[1.68] text-ink-2">{item.summary}</p>
            </section>

            {item.content_excerpt && item.content_excerpt !== item.summary && (
              <section aria-labelledby="excerpt-heading" className="mt-7">
                <h2 id="excerpt-heading" className="rule-label mb-2 !text-ink-2">
                  From the source
                </h2>
                <div className="prose-editorial border-l-2 border-line pl-4">
                  {item.content_excerpt.split(/\n{2,}/).map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
                </div>
              </section>
            )}

            <section aria-labelledby="topics-heading" className="mt-7">
              <div className="mb-2.5 flex items-center gap-2">
                <h2 id="topics-heading" className="rule-label !text-ink-2">
                  Filed under
                </h2>
                <span className="h-px flex-1 bg-line" aria-hidden />
              </div>
              <TopicTags topics={item.topics} limit={10} />
            </section>

            <section className="mt-7 rounded-[var(--radius-md)] border border-line bg-surface p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-paper">
                  <Radio className="size-4 text-accent" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-ink">Original source</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    Quasar stores the summary and metadata. The full story lives at{" "}
                    <span className="mono text-ink-2">{host}</span>.
                  </p>
                  <a
                    href={item.original_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link-underline mt-2 inline-flex max-w-full items-center gap-1 text-[12px] font-medium text-accent"
                  >
                    <span className="truncate">{item.original_url}</span>
                    <ArrowUpRight className="size-3 shrink-0" aria-hidden />
                  </a>
                </div>
              </div>
            </section>
          </div>

          <aside className="space-y-3" aria-label="Item details">
            <div className="panel p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="rule-label">Signal</p>
                  <p className="display mt-1 text-[30px] leading-none font-semibold tracking-[-0.03em]">
                    {score}
                    <span className="ml-0.5 text-[13px] font-normal text-muted">/100</span>
                  </p>
                </div>
                <RelevanceMeter score={item.relevance_score} />
              </div>
              <p className="mt-2 text-[12px] font-medium" style={{ color: typeColor(item.content_type) }}>
                {signalLabel}
              </p>
              <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.min(100, Math.max(2, score))}%`,
                    background: typeColor(item.content_type),
                  }}
                />
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted">
                Ranking blends freshness, source priority, content type, summary quality, and engagement signals.
              </p>
            </div>

            <div className="panel p-4">
              <p className="rule-label mb-2.5">Source</p>
              <div className="flex items-center gap-2">
                <SourceMark sourceKey={item.source_key} sourceName={item.source_name} />
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-ink">{item.source_name ?? "Quasar"}</p>
                  <p className="mono truncate text-[10px] text-muted">{item.source_key ?? "internal"}</p>
                </div>
              </div>
              <dl className="mt-3 space-y-2 border-t border-line pt-3 text-[11.5px]">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Published</dt>
                  <dd className="text-right text-ink-2">{formatDate(item.published_at)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Collected</dt>
                  <dd className="text-right text-ink-2">{formatDateTime(item.first_seen_at)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Stored as</dt>
                  <dd className="text-right capitalize text-ink-2">{item.content_type}</dd>
                </div>
                {item.external_id && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Source ID</dt>
                    <dd className="mono max-w-[150px] truncate text-right text-ink-2">{item.external_id}</dd>
                  </div>
                )}
              </dl>
            </div>

            {facts.length > 0 && (
              <div className="panel p-4">
                <p className="rule-label mb-2.5">At a glance</p>
                <dl className="space-y-2 text-[11.5px]">
                  {facts.map((fact) => (
                    <div key={fact.label} className="flex justify-between gap-3">
                      <dt className="text-muted">{fact.label}</dt>
                      <dd className="max-w-[160px] truncate text-right text-ink-2" title={fact.value}>
                        {fact.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            <div className="panel p-4">
              <p className="rule-label mb-2.5">Your state</p>
              <div className="space-y-2 text-[12px]">
                <p className="flex items-center gap-2 text-ink-2">
                  {item.is_bookmarked === 1 ? (
                    <Bookmark className="size-3.5 text-accent" fill="currentColor" aria-hidden />
                  ) : (
                    <Bookmark className="size-3.5 text-muted" aria-hidden />
                  )}
                  {item.is_bookmarked === 1 ? "Bookmarked" : "Not bookmarked"}
                </p>
                <p className="flex items-center gap-2 text-ink-2">
                  <CheckCircle2 className="size-3.5 text-muted" aria-hidden />
                  {item.is_read === 1 ? "Marked read" : "Unread"}
                </p>
              </div>
            </div>
          </aside>
        </div>
      </article>

      {related.length > 0 && (
        <section className="mt-10 border-t border-line pt-6" aria-labelledby="related-heading">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <p className="rule-label">Keep reading</p>
              <h2 id="related-heading" className="display mt-1 text-[23px] font-semibold tracking-[-0.025em]">
                Related signal
              </h2>
            </div>
            <Link href="/feed" className="btn btn-ghost !text-[12px]">
              All items
            </Link>
          </div>
          <ul className="grid gap-0 border-t border-line md:grid-cols-2">
            {related.map((entry) => (
              <li key={entry.id} className="border-b border-line md:[&:nth-child(odd)]:border-r md:[&:nth-child(odd)]:pr-6 md:[&:nth-child(even)]:pl-6">
                <Link href={`/items/${entry.id}`} className="group block py-4">
                  <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <TypeBadge type={entry.content_type} />
                    <MetaDot />
                    <span className="text-[11px] text-muted">{entry.source_name}</span>
                    <MetaDot />
                    <RelativeTime iso={entry.published_at} />
                  </div>
                  <p className="feed-title !text-[17px] group-hover:!text-accent">{entry.title}</p>
                  <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-muted">{entry.summary}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
