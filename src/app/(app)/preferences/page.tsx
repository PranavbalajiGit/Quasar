import Link from "next/link";
import { ArrowUpRight, Fingerprint, ShieldCheck } from "lucide-react";
import { PageHeader, StatStrip } from "@/components/app/page-header";
import { PreferencesForm } from "@/components/preferences/preferences-form";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getFeedStats, getPreferences } from "@/lib/feed";
import { listSources, listTopics } from "@/lib/user-data";
import { formatRelative } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata = { title: "Preferences" };

export default async function PreferencesPage() {
  const user = await requireUser();
  const db = getDb();
  const preferences = getPreferences(db, user.id);
  const stats = getFeedStats(db, user.id);
  const counts = new Map(stats.topics.map((topic) => [topic.slug, topic.count]));
  const topics = listTopics(db).map((topic) => ({
    id: topic.id,
    slug: topic.slug,
    name: topic.name,
    count: counts.get(topic.slug) ?? 0,
  }));
  const sources = listSources(db).map((source) => ({
    id: source.id,
    key: source.key,
    name: source.name,
    enabled: source.is_enabled === 1,
  }));

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
      <PageHeader
        kicker="Your desk"
        title="Preferences"
        description="Shape the blend without closing the firehose. Preference boosts are gentle, mute rules are explicit, and everything is scoped to this account."
        meta={
          <>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
              <Fingerprint className="size-3 text-accent" aria-hidden /> Private to {user.email}
            </span>
            <span className="text-line-strong" aria-hidden>
              ·
            </span>
            <span className="mono text-[11px] text-muted">
              {stats.lastRefresh ? `synced ${formatRelative(stats.lastRefresh)}` : "sample desk"}
            </span>
          </>
        }
        actions={
          <Link href="/feed" className="btn btn-outline">
            Back to the feed
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        }
      />

      <StatStrip
        className="mb-5"
        items={[
          { label: "Preferred types", value: preferences.preferred_content_types.length },
          { label: "Preferred topics", value: preferences.preferred_topic_ids.length },
          { label: "Muted topics", value: preferences.muted_topic_ids.length },
          {
            label: "Muted sources",
            value: preferences.muted_source_ids.length,
            note: preferences.hide_muted ? "hidden from default feed" : "still visible in the feed",
          },
        ]}
      />

      <PreferencesForm
        displayName={user.displayName}
        email={user.email}
        role={user.role}
        preferences={preferences}
        topics={topics}
        sources={sources}
      />

      <section className="mt-6 flex flex-col gap-3 rounded-[var(--radius-md)] border border-line bg-surface px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          <div>
            <p className="text-[12.5px] font-semibold text-ink">Stored server-side, never shared</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
              Bookmarks, read state, and these preferences belong to your user ID. There is no public
              profile and no cross-account reading history.
            </p>
          </div>
        </div>
        <Link href="/bookmarks" className="btn btn-ghost shrink-0 self-start !text-[12px] sm:self-auto">
          Open your reading list
        </Link>
      </section>
    </div>
  );
}
