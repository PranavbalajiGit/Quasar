"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Copy,
  Database,
  KeyRound,
  Loader2,
  Mail,
  Play,
  Plus,
  RefreshCw,
  Rss,
  Server,
  ShieldCheck,
  ShieldOff,
  UserPlus,
  Users,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { DevelopersAdmin } from "@/components/admin/developers-admin";
import type { Developer, IngestionRun, SourceRunLog, UserRole } from "@/types";
import { cn, formatDateTime, formatRelative } from "@/lib/utils";

export interface AdminSource {
  id: string;
  key: string;
  name: string;
  source_type: "api" | "rss" | "atom";
  feed_url: string | null;
  is_enabled: number;
  poll_interval_minutes: number;
  priority: number;
  last_attempted_at: string | null;
  last_success_at: string | null;
  last_error: string | null;
  created_at: string;
}

export interface AdminUser {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
  is_active: number;
  created_at: string;
  bookmarks: number;
}

export interface AdminInvite {
  id: string;
  email: string;
  role: UserRole;
  expires_at: string;
  created_at: string;
  invited_by_name: string | null;
}

export interface RunWithLogs extends IngestionRun {
  logs: SourceRunLog[];
}

interface RunResponse {
  ok?: boolean;
  status?: string;
  created?: number;
  updated?: number;
  skipped?: number;
  errors?: number;
  message?: string;
  sources?: {
    source: string;
    status: string;
    fetched: number;
    created: number;
    updated: number;
    error: string | null;
  }[];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok) throw new Error(data?.error || "The request could not be completed.");
  return data as T;
}

function statusTone(status: string): string {
  if (status === "success") return "text-success";
  if (status === "partial") return "text-signal";
  if (status === "running") return "text-accent";
  if (status === "skipped") return "text-muted";
  return "text-danger";
}

function StatusIcon({ status }: { status: string }) {
  if (status === "success") return <CheckCircle2 className="size-3.5" aria-hidden />;
  if (status === "running") return <Loader2 className="size-3.5 animate-spin" aria-hidden />;
  if (status === "partial" || status === "skipped") return <AlertTriangle className="size-3.5" aria-hidden />;
  return <XCircle className="size-3.5" aria-hidden />;
}

function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className="group relative inline-flex shrink-0 items-center disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        className={cn(
          "block h-5 w-9 rounded-full border transition-colors",
          checked ? "border-accent bg-accent" : "border-line-strong bg-surface-3",
        )}
        aria-hidden
      />
      <span
        className={cn(
          "absolute top-[3px] left-[3px] size-3.5 rounded-full bg-white shadow transition-transform",
          checked && "translate-x-4",
        )}
        aria-hidden
      />
    </button>
  );
}

function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success("Copied to clipboard");
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy.");
    }
  }
  return (
    <button type="button" className="btn btn-ghost !h-8 !min-h-8 !px-2 !text-[11px]" onClick={copy}>
      {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      {copied ? "Copied" : label}
    </button>
  );
}

function SectionHeading({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: typeof Activity;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[7px] border border-line bg-paper">
          <Icon className="size-4 text-accent" aria-hidden />
        </span>
        <div>
          <h2 className="display text-[19px] font-semibold tracking-[-0.02em]">{title}</h2>
          <p className="mt-1 max-w-[62ch] text-[12px] leading-relaxed text-muted">{description}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

export function AdminPanel({
  currentUserId,
  initialSources,
  initialUsers,
  initialInvites,
  initialRuns,
  initialDevelopers,
  cronConfigured,
  llmConfigured,
}: {
  currentUserId: string;
  initialSources: AdminSource[];
  initialUsers: AdminUser[];
  initialInvites: AdminInvite[];
  initialRuns: RunWithLogs[];
  initialDevelopers: Developer[];
  cronConfigured: boolean;
  llmConfigured: boolean;
}) {
  const router = useRouter();
  const [sources, setSources] = useState(initialSources);
  const [users, setUsers] = useState(initialUsers);
  const [invites, setInvites] = useState(initialInvites);
  const [runs, setRuns] = useState(initialRuns);

  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunResponse | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [togglingSource, setTogglingSource] = useState<string | null>(null);
  const [togglingUser, setTogglingUser] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [addPending, setAddPending] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [newSource, setNewSource] = useState({
    name: "",
    key: "",
    feedUrl: "",
    sourceType: "rss" as "rss" | "atom",
    priority: 5,
  });

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<UserRole>("user");
  const [invitePending, setInvitePending] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  useEffect(() => setSources(initialSources), [initialSources]);
  useEffect(() => setUsers(initialUsers), [initialUsers]);
  useEffect(() => setInvites(initialInvites), [initialInvites]);
  useEffect(() => setRuns(initialRuns), [initialRuns]);

  const latestRun = runs[0] ?? null;
  const enabledCount = sources.filter((source) => source.is_enabled === 1).length;
  const failingSources = sources.filter((source) => source.last_error).length;

  async function runIngestion() {
    setRunning(true);
    setRunError(null);
    setRunResult(null);
    try {
      const data = await postJson<RunResponse>("/api/admin/ingest", {});
      setRunResult(data);
      if (data.status === "failed") {
        toast.error("Ingestion finished with errors.");
      } else {
        toast.success(
          `Ingestion ${data.status ?? "finished"} · ${data.created ?? 0} new, ${data.updated ?? 0} updated`,
        );
      }
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Ingestion could not run.";
      setRunError(message);
      toast.error(message);
    } finally {
      setRunning(false);
    }
  }

  async function handleToggleSource(source: AdminSource) {
    const enabled = source.is_enabled !== 1;
    setTogglingSource(source.id);
    setSources((current) =>
      current.map((entry) => (entry.id === source.id ? { ...entry, is_enabled: enabled ? 1 : 0 } : entry)),
    );
    try {
      await postJson(`/api/admin/sources/${source.id}/toggle`, { enabled });
      toast.success(`${source.name} ${enabled ? "enabled" : "paused"}`);
      router.refresh();
    } catch (error) {
      setSources((current) =>
        current.map((entry) => (entry.id === source.id ? { ...entry, is_enabled: enabled ? 0 : 1 } : entry)),
      );
      toast.error(error instanceof Error ? error.message : "Could not update source.");
    } finally {
      setTogglingSource(null);
    }
  }

  async function addSource(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddPending(true);
    setAddError(null);
    try {
      await postJson("/api/admin/sources", {
        name: newSource.name.trim(),
        key: newSource.key.trim(),
        feedUrl: newSource.feedUrl.trim(),
        sourceType: newSource.sourceType,
        priority: Number(newSource.priority),
      });
      toast.success("Source added");
      setNewSource({ name: "", key: "", feedUrl: "", sourceType: "rss", priority: 5 });
      setAddOpen(false);
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not add source.";
      setAddError(message);
      toast.error(message);
    } finally {
      setAddPending(false);
    }
  }

  async function toggleUser(user: AdminUser) {
    const active = user.is_active !== 1;
    setTogglingUser(user.id);
    setUsers((current) =>
      current.map((entry) => (entry.id === user.id ? { ...entry, is_active: active ? 1 : 0 } : entry)),
    );
    try {
      await postJson(`/api/admin/users/${user.id}/active`, { active });
      toast.success(`${user.display_name} ${active ? "reactivated" : "disabled"}`);
      router.refresh();
    } catch (error) {
      setUsers((current) =>
        current.map((entry) => (entry.id === user.id ? { ...entry, is_active: active ? 0 : 1 } : entry)),
      );
      toast.error(error instanceof Error ? error.message : "Could not update user.");
    } finally {
      setTogglingUser(null);
    }
  }

  async function createInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInvitePending(true);
    setInviteError(null);
    setInviteLink(null);
    try {
      const data = await postJson<{ token: string; email: string; expiresAt: string }>(
        "/api/admin/users/invite",
        { email: inviteEmail.trim(), role: inviteRole },
      );
      const link = `${window.location.origin}/invite/${data.token}`;
      setInviteLink(link);
      setInviteEmail("");
      toast.success(`Invite created for ${data.email}`);
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not create invite.";
      setInviteError(message);
      toast.error(message);
    } finally {
      setInvitePending(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="panel p-4 sm:p-5" aria-labelledby="ingestion-heading">
        <SectionHeading
          icon={Play}
          title="Ingestion desk"
          description="Pull every enabled source now. Adapters run independently, so one failed feed is logged without stopping the rest."
          action={
            <button type="button" className="btn btn-primary shrink-0" onClick={runIngestion} disabled={running}>
              {running ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" aria-hidden /> Ingesting…
                </>
              ) : (
                <>
                  <RefreshCw className="size-3.5" aria-hidden /> Run ingestion
                </>
              )}
            </button>
          }
        />

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-[7px] border border-line bg-paper px-3 py-2.5">
            <p className="mono text-[9.5px] tracking-[0.1em] text-muted uppercase">Latest run</p>
            {latestRun ? (
              <>
                <p className={cn("mt-1 flex items-center gap-1.5 text-[13px] font-semibold", statusTone(latestRun.status))}>
                  <StatusIcon status={latestRun.status} />
                  <span className="capitalize">{latestRun.status}</span>
                </p>
                <p className="mono mt-0.5 text-[10.5px] text-muted">
                  {formatRelative(latestRun.started_at)} · {latestRun.triggered_by.split(":")[0]}
                </p>
              </>
            ) : (
              <p className="mt-1 text-[13px] text-muted">No runs yet</p>
            )}
          </div>
          <div className="rounded-[7px] border border-line bg-paper px-3 py-2.5">
            <p className="mono text-[9.5px] tracking-[0.1em] text-muted uppercase">Sources live</p>
            <p className="display mt-1 text-[22px] leading-none font-semibold">
              {enabledCount}
              <span className="text-[13px] font-normal text-muted">/{sources.length}</span>
            </p>
            <p className="mono mt-0.5 text-[10.5px] text-muted">
              {failingSources > 0 ? `${failingSources} reporting errors` : "all healthy"}
            </p>
          </div>
          <div className="rounded-[7px] border border-line bg-paper px-3 py-2.5">
            <p className="mono text-[9.5px] tracking-[0.1em] text-muted uppercase">Automation</p>
            <p className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-ink-2">
              {cronConfigured ? (
                <CheckCircle2 className="size-3.5 text-success" aria-hidden />
              ) : (
                <AlertTriangle className="size-3.5 text-signal" aria-hidden />
              )}
              {cronConfigured ? "Cron secret set" : "Cron secret missing"}
            </p>
            <p className="mono mt-0.5 text-[10.5px] text-muted">
              AI summaries {llmConfigured ? "enabled" : "off"}
            </p>
          </div>
        </div>

        {runError && (
          <p className="mt-3 flex items-start gap-2 rounded-[6px] border border-danger/30 bg-danger/5 px-3 py-2 text-[12px] text-danger" role="alert">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {runError}
          </p>
        )}

        {runResult && (
          <div className="mt-3 rounded-[6px] border border-line bg-paper p-3" role="status">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
              <span className={cn("inline-flex items-center gap-1.5 font-semibold capitalize", statusTone(runResult.status ?? ""))}>
                <StatusIcon status={runResult.status ?? ""} />
                {runResult.status ?? "finished"}
              </span>
              <span className="mono text-muted">
                <span className="text-success">{runResult.created ?? 0}</span> new
              </span>
              <span className="mono text-muted">
                <span className="text-ink-2">{runResult.updated ?? 0}</span> updated
              </span>
              <span className="mono text-muted">
                <span className="text-ink-2">{runResult.skipped ?? 0}</span> skipped
              </span>
              <span className="mono text-muted">
                <span className={runResult.errors ? "text-danger" : "text-ink-2"}>{runResult.errors ?? 0}</span> errors
              </span>
            </div>
            {runResult.sources && runResult.sources.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {runResult.sources.map((source) => (
                  <li
                    key={source.source}
                    className={cn(
                      "mono inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px]",
                      source.status === "failed"
                        ? "border-danger/35 text-danger"
                        : source.status === "partial"
                          ? "border-signal/35 text-signal"
                          : "border-line text-muted",
                    )}
                    title={source.error ?? `${source.fetched} fetched`}
                  >
                    {source.source} · {source.status}
                  </li>
                ))}
              </ul>
            )}
            {runResult.message && <p className="mt-2 text-[11.5px] text-muted">{runResult.message}</p>}
          </div>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start">
        <section className="panel p-4 sm:p-5" aria-labelledby="sources-heading">
          <SectionHeading
            icon={Server}
            title="Sources"
            description="Enabled sources are polled by scheduled and manual runs. Pause a feed without deleting its history."
            action={
              <button
                type="button"
                className="btn btn-outline shrink-0 !h-8 !min-h-8 !text-[12px]"
                onClick={() => setAddOpen((value) => !value)}
                aria-expanded={addOpen}
              >
                {addOpen ? <X className="size-3.5" aria-hidden /> : <Plus className="size-3.5" aria-hidden />}
                {addOpen ? "Close" : "Add feed"}
              </button>
            }
          />

          {addOpen && (
            <form onSubmit={addSource} className="mb-4 rounded-[7px] border border-line bg-paper p-3">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="source-name" className="field-label">
                    Name
                  </label>
                  <input
                    id="source-name"
                    className="input !py-1.5 !text-[13px]"
                    value={newSource.name}
                    onChange={(event) => setNewSource((current) => ({ ...current, name: event.target.value }))}
                    placeholder="The Gradient"
                    required
                    maxLength={80}
                  />
                </div>
                <div>
                  <label htmlFor="source-key" className="field-label">
                    Key
                  </label>
                  <input
                    id="source-key"
                    className="input !py-1.5 !text-[13px]"
                    value={newSource.key}
                    onChange={(event) => setNewSource((current) => ({ ...current, key: event.target.value }))}
                    placeholder="the-gradient"
                    required
                    maxLength={40}
                    pattern="[a-zA-Z0-9-]+"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="source-url" className="field-label">
                    Feed URL
                  </label>
                  <input
                    id="source-url"
                    className="input !py-1.5 !text-[13px]"
                    value={newSource.feedUrl}
                    onChange={(event) => setNewSource((current) => ({ ...current, feedUrl: event.target.value }))}
                    placeholder="https://example.com/feed.xml"
                    type="url"
                    required
                    maxLength={500}
                  />
                </div>
                <div>
                  <label htmlFor="source-type" className="field-label">
                    Feed format
                  </label>
                  <select
                    id="source-type"
                    className="select !py-1.5 !text-[13px]"
                    value={newSource.sourceType}
                    onChange={(event) =>
                      setNewSource((current) => ({
                        ...current,
                        sourceType: event.target.value as "rss" | "atom",
                      }))
                    }
                  >
                    <option value="rss">RSS 2.0</option>
                    <option value="atom">Atom</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="source-priority" className="field-label">
                    Priority (1 highest)
                  </label>
                  <input
                    id="source-priority"
                    className="input !py-1.5 !text-[13px]"
                    type="number"
                    min={1}
                    max={10}
                    value={newSource.priority}
                    onChange={(event) =>
                      setNewSource((current) => ({ ...current, priority: Number(event.target.value) }))
                    }
                    required
                  />
                </div>
              </div>
              {addError && <p className="mt-2 text-[11.5px] text-danger">{addError}</p>}
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-[11px] text-muted">New feeds start enabled and join the next run.</p>
                <button type="submit" className="btn btn-primary !h-8 !min-h-8 !text-[12px]" disabled={addPending}>
                  {addPending ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Rss className="size-3.5" aria-hidden />
                  )}
                  Add source
                </button>
              </div>
            </form>
          )}

          <ul className="divide-y divide-line border-y border-line">
            {sources.map((source) => (
              <li key={source.id} className="py-3">
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      "mt-1.5 size-1.5 shrink-0 rounded-full",
                      source.last_error ? "bg-danger" : source.is_enabled ? "bg-success" : "bg-line-strong",
                    )}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="text-[13px] font-semibold text-ink">{source.name}</p>
                      <span className="tag !py-0 !text-[9.5px] uppercase">{source.source_type}</span>
                      <span className="mono text-[9.5px] text-muted">#{source.priority}</span>
                      {source.is_enabled === 0 && (
                        <span className="tag border-dashed !py-0 !text-[9.5px]">paused</span>
                      )}
                    </div>
                    <p className="mono mt-1 truncate text-[10.5px] text-muted" title={source.feed_url ?? source.key}>
                      {source.key} · {source.feed_url ?? "built-in adapter"}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="size-3" aria-hidden />
                        every {source.poll_interval_minutes}m
                      </span>
                      <span>
                        {source.last_success_at
                          ? `synced ${formatRelative(source.last_success_at)}`
                          : "never synced"}
                      </span>
                    </p>
                    {source.last_error && (
                      <p className="mt-1.5 rounded-[4px] border border-danger/25 bg-danger/5 px-2 py-1 text-[10.5px] leading-relaxed text-danger">
                        {source.last_error}
                      </p>
                    )}
                  </div>
                  <Switch
                    checked={source.is_enabled === 1}
                    onChange={() => handleToggleSource(source)}
                    disabled={togglingSource === source.id}
                    label={`${source.is_enabled === 1 ? "Pause" : "Enable"} ${source.name}`}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel p-4 sm:p-5" aria-labelledby="runs-heading">
          <SectionHeading
            icon={Activity}
            title="Run history"
            description="Every pull, its per-source outcome, and the errors worth fixing."
          />
          {runs.length === 0 ? (
            <p className="rounded-[7px] border border-dashed border-line px-3 py-6 text-center text-[12px] text-muted">
              No ingestion runs recorded yet.
            </p>
          ) : (
            <ol className="space-y-2">
              {runs.map((run, index) => (
                <li key={run.id}>
                  <details className="group rounded-[7px] border border-line bg-paper" open={index === 0}>
                    <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
                      <span className={cn("shrink-0", statusTone(run.status))}>
                        <StatusIcon status={run.status} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline gap-x-2">
                          <span className={cn("text-[12px] font-semibold capitalize", statusTone(run.status))}>
                            {run.status}
                          </span>
                          <span className="mono text-[10px] text-muted">
                            {formatRelative(run.started_at)}
                          </span>
                        </span>
                        <span className="mono mt-0.5 block truncate text-[10px] text-muted">
                          {run.triggered_by} · +{run.items_created} new · {run.items_updated} updated
                          {run.error_count > 0 ? ` · ${run.error_count} errors` : ""}
                        </span>
                      </span>
                      <ChevronDown
                        className="size-3.5 shrink-0 text-muted transition-transform group-open:rotate-180"
                        aria-hidden
                      />
                    </summary>
                    <div className="border-t border-line px-3 py-2.5">
                      <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10.5px]">
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted">Started</dt>
                          <dd className="text-right text-ink-2" suppressHydrationWarning>
                            {formatDateTime(run.started_at)}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted">Finished</dt>
                          <dd className="text-right text-ink-2" suppressHydrationWarning>
                            {run.finished_at ? formatDateTime(run.finished_at) : "—"}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted">Skipped</dt>
                          <dd className="mono text-ink-2">{run.items_skipped}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted">Errors</dt>
                          <dd className={cn("mono", run.error_count ? "text-danger" : "text-ink-2")}>
                            {run.error_count}
                          </dd>
                        </div>
                      </dl>

                      {run.logs.length > 0 && (
                        <ul className="mt-2 space-y-1 border-t border-line pt-2">
                          {run.logs.map((log) => (
                            <li key={log.id} className="flex items-start gap-2 text-[10.5px]">
                              <span className={cn("mt-0.5 shrink-0", statusTone(log.status))}>
                                <StatusIcon status={log.status} />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-baseline gap-x-2">
                                  <span className="font-medium text-ink-2">{log.source_key}</span>
                                  <span className={cn("capitalize", statusTone(log.status))}>{log.status}</span>
                                  <span className="mono text-muted">
                                    {log.items_fetched} fetched · {log.items_created} new
                                  </span>
                                </span>
                                {log.error_message && (
                                  <span className="mt-0.5 block break-words text-danger">{log.error_message}</span>
                                )}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {run.error_summary && (
                        <p className="mt-2 border-t border-line pt-2 text-[10.5px] leading-relaxed text-danger">
                          {run.error_summary}
                        </p>
                      )}
                    </div>
                  </details>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start">
        <section className="panel p-4 sm:p-5" aria-labelledby="users-heading">
          <SectionHeading
            icon={Users}
            title="People"
            description="Ten seats, invite-only. Disabling a user immediately revokes their sessions."
          />
          <ul className="divide-y divide-line border-y border-line">
            {users.map((user) => (
              <li key={user.id} className="flex items-start gap-3 py-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft font-display text-[10px] font-bold text-accent">
                  {user.display_name
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((part) => part[0]?.toUpperCase())
                    .join("")}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="text-[13px] font-semibold text-ink">{user.display_name}</p>
                    <span
                      className={cn(
                        "tag !py-0 !text-[9.5px] capitalize",
                        user.role === "admin" && "border-accent/40 text-accent",
                      )}
                    >
                      {user.role}
                    </span>
                    {user.is_active === 0 && (
                      <span className="tag border-dashed !py-0 !text-[9.5px] text-danger">disabled</span>
                    )}
                    {user.id === currentUserId && (
                      <span className="mono text-[9.5px] text-muted">you</span>
                    )}
                  </div>
                  <p className="mono mt-0.5 truncate text-[10.5px] text-muted">{user.email}</p>
                  <p className="mono mt-0.5 text-[10px] text-muted">
                    {user.bookmarks} bookmarks · joined {formatRelative(user.created_at)}
                  </p>
                </div>
                <button
                  type="button"
                  className={cn("btn !h-7 !min-h-7 !px-2 !text-[10.5px]", user.is_active === 1 ? "btn-danger" : "btn-outline")}
                  onClick={() => toggleUser(user)}
                  disabled={togglingUser === user.id || user.id === currentUserId}
                  title={user.id === currentUserId ? "You cannot disable your own account" : undefined}
                >
                  {togglingUser === user.id ? (
                    <Loader2 className="size-3 animate-spin" aria-hidden />
                  ) : user.is_active === 1 ? (
                    <ShieldOff className="size-3" aria-hidden />
                  ) : (
                    <ShieldCheck className="size-3" aria-hidden />
                  )}
                  {user.is_active === 1 ? "Disable" : "Enable"}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel p-4 sm:p-5" aria-labelledby="invites-heading">
          <SectionHeading
            icon={UserPlus}
            title="Invites"
            description="Invite links are single-use and expire in seven days."
          />

          <form onSubmit={createInvite} className="space-y-2.5">
            <div>
              <label htmlFor="invite-email" className="field-label">
                Email
              </label>
              <input
                id="invite-email"
                type="email"
                className="input !py-1.5 !text-[13px]"
                value={inviteEmail}
                onChange={(event) => setInviteEmail(event.target.value)}
                placeholder="researcher@example.com"
                required
                maxLength={200}
                autoComplete="off"
              />
            </div>
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <label htmlFor="invite-role" className="field-label">
                  Role
                </label>
                <select
                  id="invite-role"
                  className="select !py-1.5 !text-[13px]"
                  value={inviteRole}
                  onChange={(event) => setInviteRole(event.target.value as UserRole)}
                >
                  <option value="user">Reader</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <button type="submit" className="btn btn-primary !h-9 !text-[12px]" disabled={invitePending}>
                {invitePending ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <Mail className="size-3.5" aria-hidden />
                )}
                Invite
              </button>
            </div>
          </form>

          {inviteError && <p className="mt-2 text-[11.5px] text-danger">{inviteError}</p>}

          {inviteLink && (
            <div className="mt-3 rounded-[6px] border border-success/35 bg-success/5 p-2.5">
              <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-success">
                <CheckCircle2 className="size-3.5" aria-hidden /> Invite ready
              </p>
              <p className="mono mt-1 break-all text-[10.5px] text-ink-2">{inviteLink}</p>
              <div className="mt-1.5 flex items-center gap-1">
                <CopyButton value={inviteLink} label="Copy invite link" />
                <a href={inviteLink} className="btn btn-ghost !h-8 !min-h-8 !px-2 !text-[11px]" target="_blank" rel="noreferrer">
                  Preview
                  <ArrowUpRight className="size-3" aria-hidden />
                </a>
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-muted">
                The raw link is shown once. Only its hash is stored.
              </p>
            </div>
          )}

          <div className="mt-4 border-t border-line pt-3">
            <p className="rule-label mb-2">Pending invites</p>
            {invites.length === 0 ? (
              <p className="text-[11.5px] text-muted">No pending invites.</p>
            ) : (
              <ul className="space-y-2">
                {invites.map((invite) => (
                  <li key={invite.id} className="rounded-[6px] border border-line bg-paper px-2.5 py-2">
                    <p className="truncate text-[12px] font-medium text-ink-2">{invite.email}</p>
                    <p className="mono mt-0.5 text-[10px] text-muted">
                      {invite.role} · expires {formatRelative(invite.expires_at)}
                      {invite.invited_by_name ? ` · by ${invite.invited_by_name}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <DevelopersAdmin initialDevelopers={initialDevelopers} />

      <section className="grid gap-3 sm:grid-cols-2" aria-label="Operational notes">
        <div className="panel p-4">
          <div className="flex items-center gap-2">
            <Zap className="size-4 text-accent" aria-hidden />
            <h2 className="text-[13px] font-semibold text-ink">Scheduled ingestion</h2>
          </div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
            GitHub Actions calls the cron endpoint every four hours. The endpoint requires{" "}
            <span className="mono text-ink-2">Authorization: Bearer $CRON_SECRET</span>.
          </p>
          <div className="mt-2 flex items-center gap-1">
            <code className="mono truncate rounded border border-line bg-paper px-1.5 py-1 text-[10px] text-ink-2">
              POST /api/cron/ingest
            </code>
            <CopyButton value="/api/cron/ingest" label="Endpoint" />
          </div>
        </div>
        <div className="panel p-4">
          <div className="flex items-center gap-2">
            <KeyRound className="size-4 text-accent" aria-hidden />
            <h2 className="text-[13px] font-semibold text-ink">Optional AI enrichment</h2>
          </div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
            {llmConfigured
              ? "An OpenAI-compatible endpoint is configured. Only brand-new items are summarised, and failures fall back to the source summary."
              : "Disabled. Summaries come from the source and no paid service is called. Set LLM_BASE_URL, LLM_API_KEY, and LLM_MODEL to enable it."}
          </p>
          <p className="mono mt-2 flex items-center gap-1.5 text-[10.5px] text-muted">
            <Database className="size-3" aria-hidden />
            {llmConfigured ? "LLM enrichment on" : "LLM enrichment off"}
          </p>
        </div>
      </section>
    </div>
  );
}
