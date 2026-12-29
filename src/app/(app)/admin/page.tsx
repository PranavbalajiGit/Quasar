import { AlertTriangle, ShieldCheck } from "lucide-react";
import { AdminPanel, type AdminInvite, type AdminSource, type AdminUser, type RunWithLogs } from "@/components/admin/admin-panel";
import { PageHeader, StatStrip } from "@/components/app/page-header";
import { requireAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listDevelopers } from "@/lib/developers";
import { getFeedStats } from "@/lib/feed";
import { llmConfigured } from "@/lib/ingestion/enrich";
import {
  adminStats,
  listIngestionRuns,
  listSourceLogs,
  listSources,
  listUsers,
  pendingInvites,
} from "@/lib/user-data";
import { formatRelative } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata = { title: "Admin" };

export default async function AdminPage() {
  const user = await requireAdmin();
  const db = getDb();
  const sources = listSources(db) as AdminSource[];
  const users = listUsers(db) as AdminUser[];
  const invites = pendingInvites(db) as AdminInvite[];
  const runs: RunWithLogs[] = listIngestionRuns(db, 10).map((run) => ({
    ...run,
    logs: listSourceLogs(db, run.id),
  }));
  const stats = adminStats(db);
  const feedStats = getFeedStats(db, user.id);
  const cronConfigured = Boolean(process.env.CRON_SECRET);

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
      <PageHeader
        kicker="Operations"
        title="Admin desk"
        description="Run ingestion, watch source health, manage the invite list and developer directory, and keep the private desk honest. Every control here is admin-only and checked on the server."
        meta={
          <>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
              <ShieldCheck className="size-3 text-accent" aria-hidden /> Signed in as {user.displayName}
            </span>
            <span className="text-line-strong" aria-hidden>
              ·
            </span>
            <span className="mono text-[11px] text-muted">
              {feedStats.lastRefresh ? `last live pull ${formatRelative(feedStats.lastRefresh)}` : "no live pull yet"}
            </span>
          </>
        }
      />

      <StatStrip
        className="mb-5"
        items={[
          { label: "Active people", value: stats.users, note: `${users.length} accounts total` },
          { label: "Items indexed", value: stats.items, note: feedStats.seedItems > 0 ? `${feedStats.seedItems} sample items` : undefined },
          { label: "Ingestion runs", value: stats.runs },
          {
            label: "Source errors",
            value: stats.failedSources,
            tone: stats.failedSources > 0 ? "--danger" : undefined,
            note: `${feedStats.enabledSources}/${feedStats.totalSources} sources live`,
          },
        ]}
      />

      {!cronConfigured && (
        <div className="mb-5 flex items-start gap-2.5 rounded-[var(--radius-md)] border border-signal/35 bg-signal/5 px-4 py-3">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-signal" aria-hidden />
          <div>
            <p className="text-[12.5px] font-semibold text-ink">Scheduled ingestion is not configured</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
              Set <span className="mono text-ink-2">CRON_SECRET</span> in the server environment and configure
              the GitHub Actions workflow. Manual runs below still work in the meantime.
            </p>
          </div>
        </div>
      )}

      <AdminPanel
        currentUserId={user.id}
        initialSources={sources}
        initialUsers={users}
        initialInvites={invites}
        initialRuns={runs}
        initialDevelopers={listDevelopers(db)}
        cronConfigured={cronConfigured}
        llmConfigured={llmConfigured()}
      />
    </div>
  );
}
