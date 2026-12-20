"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Filter, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { CONTENT_TYPE_LABELS, CONTENT_TYPES, type ContentType } from "@/types";
import { parseFeedFilters } from "@/lib/feed";

interface Option {
  key: string;
  name: string;
}

export function FilterBar({
  topics,
  sources,
}: {
  topics: { slug: string; name: string }[];
  sources: Option[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const filters = parseFeedFilters(searchParams);

  function push(params: URLSearchParams) {
    params.delete("page");
    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${pathname}?${query}` : pathname);
    });
  }

  function navigate(mutate: (params: URLSearchParams) => void) {
    const params = new URLSearchParams(searchParams.toString());
    mutate(params);
    push(params);
  }

  function toggleList(key: string, value: string) {
    navigate((params) => {
      const current = (params.get(key) ?? "").split(",").filter(Boolean);
      const next = current.includes(value) ? current.filter((entry) => entry !== value) : [...current, value];
      if (next.length) params.set(key, next.join(","));
      else params.delete(key);
    });
  }

  function clearAll() {
    startTransition(() => router.push(pathname));
  }

  const activeCount =
    filters.types.length +
    filters.sourceKeys.length +
    filters.topicSlugs.length +
    (filters.dateRange !== "all" ? 1 : 0) +
    (filters.readState !== "all" ? 1 : 0) +
    (filters.minRelevance > 0 ? 1 : 0) +
    (filters.query ? 1 : 0);

  const chips: { label: string; onRemove: () => void }[] = [
    ...filters.types.map((type) => ({
      label: CONTENT_TYPE_LABELS[type],
      onRemove: () => toggleList("type", type),
    })),
    ...filters.topicSlugs.map((slug) => ({
      label: topics.find((topic) => topic.slug === slug)?.name ?? slug,
      onRemove: () => toggleList("topic", slug),
    })),
    ...filters.sourceKeys.map((key) => ({
      label: sources.find((source) => source.key === key)?.name ?? key,
      onRemove: () => toggleList("source", key),
    })),
    ...(filters.dateRange !== "all"
      ? [
          {
            label:
              filters.dateRange === "7d"
                ? "Last 7 days"
                : filters.dateRange === "30d"
                  ? "Last 30 days"
                  : filters.dateRange === "today"
                    ? "Today"
                    : "Custom dates",
            onRemove: () =>
              navigate((params) => {
                params.delete("date");
                params.delete("from");
                params.delete("to");
              }),
          },
        ]
      : []),
    ...(filters.readState !== "all"
      ? [
          {
            label: filters.readState === "unread" ? "Unread only" : "Read only",
            onRemove: () => navigate((params) => params.delete("read")),
          },
        ]
      : []),
    ...(filters.minRelevance > 0
      ? [
          {
            label: `Score ≥ ${filters.minRelevance}`,
            onRemove: () => navigate((params) => params.delete("minScore")),
          },
        ]
      : []),
    ...(filters.query
      ? [
          {
            label: `“${filters.query}”`,
            onRemove: () => navigate((params) => params.delete("q")),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="segmented" role="group" aria-label="Sort order">
            <button
              type="button"
              data-active={filters.sort === "latest"}
              onClick={() => navigate((params) => params.set("sort", "latest"))}
            >
              Latest
            </button>
            <button
              type="button"
              data-active={filters.sort === "top"}
              onClick={() => navigate((params) => params.set("sort", "top"))}
            >
              Top signal
            </button>
          </div>
          {pending && <span className="mono text-[10px] text-muted">updating…</span>}
        </div>

        <button
          type="button"
          className="btn btn-outline"
          aria-expanded={open}
          aria-controls="feed-filters"
          onClick={() => setOpen((value) => !value)}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden />
          Filters
          {activeCount > 0 && (
            <span className="mono rounded-full bg-accent px-1.5 py-0.5 text-[10px] leading-none text-accent-ink">
              {activeCount}
            </span>
          )}
          <ChevronDown
            className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              className="tag !cursor-pointer hover:!border-accent hover:!text-accent"
              onClick={chip.onRemove}
              aria-label={`Remove filter ${chip.label}`}
            >
              {chip.label}
              <X className="size-3" aria-hidden />
            </button>
          ))}
          <button type="button" className="btn btn-ghost !h-7 !min-h-7 !px-2 text-[11px]" onClick={clearAll}>
            <RotateCcw className="size-3" aria-hidden />
            Clear all
          </button>
        </div>
      )}

      {open && (
        <div id="feed-filters" className="panel animate-rise overflow-hidden">
          <div className="grid gap-6 p-4 sm:p-5 lg:grid-cols-[1.15fr_1fr_1fr]">
            <section aria-labelledby="filter-type">
              <h3 id="filter-type" className="rule-label mb-2.5">
                Content type
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {CONTENT_TYPES.map((type: ContentType) => {
                  const active = filters.types.includes(type);
                  return (
                    <button
                      key={type}
                      type="button"
                      className={`tag !cursor-pointer ${active ? "!border-accent !bg-accent-soft !text-accent" : ""}`}
                      aria-pressed={active}
                      onClick={() => toggleList("type", type)}
                    >
                      {CONTENT_TYPE_LABELS[type]}
                    </button>
                  );
                })}
              </div>

              <h3 className="rule-label mt-5 mb-2.5">Published</h3>
              <select
                className="select !py-2 text-[13px]"
                value={filters.dateRange}
                onChange={(event) =>
                  navigate((params) => {
                    const value = event.target.value;
                    if (value === "all") params.delete("date");
                    else params.set("date", value);
                    if (value !== "custom") {
                      params.delete("from");
                      params.delete("to");
                    }
                  })
                }
                aria-label="Published date range"
              >
                <option value="all">Any time</option>
                <option value="today">Today</option>
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
                <option value="custom">Custom range</option>
              </select>

              {filters.dateRange === "custom" && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <label className="text-[11px] text-muted">
                    From
                    <input
                      type="date"
                      className="input mt-1 !py-1.5 text-[12px]"
                      value={filters.from ?? ""}
                      onChange={(event) =>
                        navigate((params) => {
                          if (event.target.value) params.set("from", event.target.value);
                          else params.delete("from");
                        })
                      }
                    />
                  </label>
                  <label className="text-[11px] text-muted">
                    To
                    <input
                      type="date"
                      className="input mt-1 !py-1.5 text-[12px]"
                      value={filters.to ?? ""}
                      onChange={(event) =>
                        navigate((params) => {
                          if (event.target.value) params.set("to", event.target.value);
                          else params.delete("to");
                        })
                      }
                    />
                  </label>
                </div>
              )}

              <h3 className="rule-label mt-5 mb-2.5">Reading state</h3>
              <div className="flex flex-wrap gap-1.5">
                {(["all", "unread", "read"] as const).map((state) => (
                  <button
                    key={state}
                    type="button"
                    className={`tag !cursor-pointer ${filters.readState === state ? "!border-accent !bg-accent-soft !text-accent" : ""}`}
                    aria-pressed={filters.readState === state}
                    onClick={() =>
                      navigate((params) => {
                        if (state === "all") params.delete("read");
                        else params.set("read", state);
                      })
                    }
                  >
                    {state === "all" ? "Any" : state === "unread" ? "Unread" : "Read"}
                  </button>
                ))}
              </div>

              <h3 className="rule-label mt-5 mb-2.5">Minimum signal</h3>
              <select
                className="select !py-2 text-[13px]"
                value={String(filters.minRelevance)}
                onChange={(event) =>
                  navigate((params) => {
                    if (event.target.value === "0") params.delete("minScore");
                    else params.set("minScore", event.target.value);
                  })
                }
                aria-label="Minimum relevance score"
              >
                <option value="0">Any score</option>
                <option value="40">40 and above</option>
                <option value="55">55 and above</option>
                <option value="70">70 and above</option>
                <option value="85">85 and above</option>
              </select>
            </section>

            <section aria-labelledby="filter-topics">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 id="filter-topics" className="rule-label">
                  Topics
                </h3>
                {filters.topicSlugs.length > 0 && (
                  <button
                    type="button"
                    className="text-[11px] text-muted hover:text-ink"
                    onClick={() => navigate((params) => params.delete("topic"))}
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="scroll-thin max-h-52 space-y-0.5 overflow-y-auto pr-1">
                {topics.map((topic) => {
                  const active = filters.topicSlugs.includes(topic.slug);
                  return (
                    <label
                      key={topic.slug}
                      className="flex cursor-pointer items-center gap-2 rounded-[4px] px-1.5 py-1 text-[13px] text-ink-2 hover:bg-surface-2"
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleList("topic", topic.slug)}
                        className="size-3.5 accent-[var(--accent)]"
                      />
                      {topic.name}
                    </label>
                  );
                })}
              </div>
            </section>

            <section aria-labelledby="filter-sources">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 id="filter-sources" className="rule-label">
                  Sources
                </h3>
                {filters.sourceKeys.length > 0 && (
                  <button
                    type="button"
                    className="text-[11px] text-muted hover:text-ink"
                    onClick={() => navigate((params) => params.delete("source"))}
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="scroll-thin max-h-52 space-y-0.5 overflow-y-auto pr-1">
                {sources.map((source) => {
                  const active = filters.sourceKeys.includes(source.key);
                  return (
                    <label
                      key={source.key}
                      className="flex cursor-pointer items-center gap-2 rounded-[4px] px-1.5 py-1 text-[13px] text-ink-2 hover:bg-surface-2"
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleList("source", source.key)}
                        className="size-3.5 accent-[var(--accent)]"
                      />
                      {source.name}
                    </label>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2/50 px-4 py-2.5 sm:px-5">
            <p className="flex items-center gap-1.5 text-[11.5px] text-muted">
              <Filter className="size-3" aria-hidden />
              Filters combine. Results update as you select.
            </p>
            <div className="flex items-center gap-2">
              {filters.query && (
                <span className="flex items-center gap-1 text-[11.5px] text-muted">
                  <Search className="size-3" aria-hidden /> searching “{filters.query}”
                </span>
              )}
              <button type="button" className="btn btn-ghost !h-7 !min-h-7 text-[12px]" onClick={clearAll}>
                Clear all
              </button>
              <button type="button" className="btn btn-outline !h-7 !min-h-7 text-[12px]" onClick={() => setOpen(false)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
