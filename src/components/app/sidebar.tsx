"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ComponentType } from "react";
import {
  Bookmark,
  Boxes,
  CalendarDays,
  Code2,
  Database,
  FileText,
  Github,
  Inbox,
  Newspaper,
  Settings2,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
  type LucideProps,
} from "lucide-react";
import { BrandMark } from "@/components/brand";
import { CONTENT_TYPE_LABELS, CONTENT_TYPES, type ContentType } from "@/types";
import { cn, formatRelative } from "@/lib/utils";
import type { AppUser } from "./app-shell";

const TYPE_ICONS: Record<ContentType, ComponentType<LucideProps>> = {
  news: Newspaper,
  papers: FileText,
  models: Boxes,
  repositories: Github,
  datasets: Database,
  tools: Wrench,
};

const TYPE_VARS: Record<ContentType, string> = {
  news: "--type-news",
  papers: "--type-papers",
  models: "--type-models",
  repositories: "--type-repositories",
  datasets: "--type-datasets",
  tools: "--type-tools",
};

export interface SidebarData {
  stats: {
    totalItems: number;
    unread: number;
    bookmarks: number;
    today: number;
    seedItems: number;
    enabledSources: number;
    totalSources: number;
    lastRefresh: string | null;
    totalByType: Record<ContentType, number>;
  };
  topics: { slug: string; name: string; count: number }[];
  sources: { key: string; name: string; count: number }[];
}

function NavItem({
  href,
  icon: Icon,
  label,
  count,
  active,
  tone,
}: {
  href: string;
  icon: ComponentType<LucideProps>;
  label: string;
  count?: number;
  active: boolean;
  tone?: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex items-center gap-2.5 rounded-[6px] px-2.5 py-[7px] text-[13px] transition-colors",
        active
          ? "bg-accent-soft font-semibold text-accent"
          : "text-ink-2 hover:bg-surface-2 hover:text-ink",
      )}
    >
      <Icon
        className="size-[15px] shrink-0"
        strokeWidth={1.8}
        style={active && tone ? { color: `var(${tone})` } : undefined}
        aria-hidden
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && count > 0 && (
        <span
          className={cn(
            "mono shrink-0 text-[10px] leading-none",
            active ? "text-accent" : "text-muted",
          )}
        >
          {count > 999 ? `${Math.floor(count / 100) / 10}k` : count}
        </span>
      )}
    </Link>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="rule-label mt-5 mb-1.5 px-2.5">{children}</p>;
}

export function AppSidebar({
  user,
  data,
  open,
  onClose,
}: {
  user: AppUser;
  data: SidebarData;
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const typeParam = params.get("type") ?? "";
  const topicParam = (params.get("topic") ?? "").split(",").filter(Boolean);
  const sourceParam = (params.get("source") ?? "").split(",").filter(Boolean);
  const readParam = params.get("read");
  const dateParam = params.get("date");
  const hasQuery = Boolean(params.get("q"));
  const plainFeed =
    pathname === "/feed" && !typeParam && !topicParam.length && !sourceParam.length && !readParam && !dateParam && !hasQuery;

  const { stats } = data;
  const topTopics = data.topics.filter((topic) => topic.count > 0).slice(0, 8);
  const topSources = data.sources.filter((source) => source.count > 0).slice(0, 5);

  return (
    <>
      {open && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] lg:hidden"
          aria-label="Close navigation"
          onClick={onClose}
        />
      )}
      <aside
        id="app-sidebar"
        aria-label="Primary navigation"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[276px] flex-col border-r border-line bg-surface transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:h-dvh lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-4">
          <Link
            href="/feed"
            className="flex items-center gap-2.5 rounded-[6px] focus-visible:outline-offset-4"
            aria-label="Quasar home"
          >
            <BrandMark />
            <span className="flex flex-col leading-none">
              <span className="wordmark text-[22px] text-ink">Quasar</span>
              <span className="mt-[3px] text-[8.5px] font-medium tracking-[0.16em] text-muted uppercase">
                Intelligence desk
              </span>
            </span>
          </Link>
          <button
            type="button"
            className="icon-btn lg:hidden"
            onClick={onClose}
            aria-label="Close navigation"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <nav className="scroll-thin flex-1 overflow-y-auto px-3 pb-4">
          <div className="mt-3 space-y-0.5">
            <NavItem
              href="/feed"
              icon={Inbox}
              label="All signal"
              count={stats.totalItems}
              active={plainFeed}
            />
            <NavItem
              href="/feed?read=unread"
              icon={Sparkles}
              label="Unread"
              count={stats.unread}
              active={pathname === "/feed" && readParam === "unread" && !typeParam}
            />
            <NavItem
              href="/bookmarks"
              icon={Bookmark}
              label="Bookmarks"
              count={stats.bookmarks}
              active={pathname === "/bookmarks"}
            />
            <NavItem
              href="/feed?date=today"
              icon={CalendarDays}
              label="Today"
              count={stats.today}
              active={pathname === "/feed" && dateParam === "today" && !typeParam}
            />
          </div>

          <SectionLabel>Content types</SectionLabel>
          <div className="space-y-0.5">
            {CONTENT_TYPES.map((type) => (
              <NavItem
                key={type}
                href={`/feed?type=${type}`}
                icon={TYPE_ICONS[type]}
                label={CONTENT_TYPE_LABELS[type]}
                count={stats.totalByType[type] ?? 0}
                active={pathname === "/feed" && typeParam === type}
                tone={TYPE_VARS[type]}
              />
            ))}
          </div>

          {topTopics.length > 0 && (
            <>
              <SectionLabel>Topics</SectionLabel>
              <div className="space-y-0.5">
                {topTopics.map((topic) => (
                  <NavItem
                    key={topic.slug}
                    href={`/feed?topic=${encodeURIComponent(topic.slug)}`}
                    icon={HashIcon}
                    label={topic.name}
                    count={topic.count}
                    active={pathname === "/feed" && topicParam.includes(topic.slug)}
                  />
                ))}
              </div>
            </>
          )}

          {topSources.length > 0 && (
            <>
              <SectionLabel>Sources</SectionLabel>
              <div className="space-y-0.5">
                {topSources.map((source) => (
                  <NavItem
                    key={source.key}
                    href={`/feed?source=${encodeURIComponent(source.key)}`}
                    icon={RadioIcon}
                    label={source.name}
                    count={source.count}
                    active={pathname === "/feed" && sourceParam.includes(source.key)}
                  />
                ))}
              </div>
            </>
          )}

          <SectionLabel>Account</SectionLabel>
          <div className="space-y-0.5">
            <NavItem
              href="/preferences"
              icon={Settings2}
              label="Preferences"
              active={pathname === "/preferences"}
            />
            <NavItem
              href="/developers"
              icon={Code2}
              label="Developers"
              active={pathname.startsWith("/developers")}
            />
            {user.role === "admin" && (
              <NavItem
                href="/admin"
                icon={ShieldCheck}
                label="Admin"
                active={pathname.startsWith("/admin")}
              />
            )}
          </div>
        </nav>

        <div className="border-t border-line p-3">
          <div className="rounded-[8px] border border-line bg-paper px-3 py-2.5">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  stats.lastRefresh ? "bg-success" : "bg-signal",
                )}
                aria-hidden
              />
              <p className="mono text-[10px] tracking-wide text-muted uppercase">
                {stats.lastRefresh ? "Sources synced" : "Awaiting first sync"}
              </p>
            </div>
            <p className="mt-1 text-[11.5px] leading-snug text-ink-2">
              {stats.lastRefresh
                ? `Last live pull ${formatRelative(stats.lastRefresh)}`
                : "Sample data is loaded. Run ingestion from Admin."}
            </p>
          </div>
          <div className="mt-2 flex items-center justify-between px-1">
            <span className="mono text-[10px] text-muted">
              {stats.seedItems > 0 ? `${stats.seedItems} sample · ` : ""}
              {stats.totalItems} indexed
            </span>
            {user.role === "admin" && (
              <Link href="/admin" className="text-[10px] text-muted hover:text-accent">
                status
              </Link>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}

function HashIcon({ className, strokeWidth, style }: LucideProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth ?? 1.8}
      strokeLinecap="round"
      className={className}
      style={style}
      aria-hidden
    >
      <path d="M10 3 8 21M16 3l-2 18M4 9h16M3 15h16" />
    </svg>
  );
}

function RadioIcon({ className, strokeWidth, style }: LucideProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth ?? 1.8}
      strokeLinecap="round"
      className={className}
      style={style}
      aria-hidden
    >
      <circle cx="12" cy="12" r="2" />
      <path d="M16.24 7.76a6 6 0 0 1 0 8.48M7.76 16.24a6 6 0 0 1 0-8.48M19.07 4.93a10 10 0 0 1 0 14.14M4.93 19.07a10 10 0 0 1 0-14.14" />
    </svg>
  );
}
