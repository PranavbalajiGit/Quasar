"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Save, SlidersHorizontal, Sparkles, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { CONTENT_TYPE_LABELS, CONTENT_TYPES, type ContentType, type UserPreferences } from "@/types";
import { cn } from "@/lib/utils";

interface TopicOption {
  id: string;
  slug: string;
  name: string;
  count: number;
}

interface SourceOption {
  id: string;
  key: string;
  name: string;
}

export function PreferencesForm({
  displayName,
  email,
  role,
  preferences,
  topics,
  sources,
}: {
  displayName: string;
  email: string;
  role: string;
  preferences: UserPreferences;
  topics: TopicOption[];
  sources: SourceOption[];
}) {
  const router = useRouter();
  const [name, setName] = useState(displayName);
  const [types, setTypes] = useState<ContentType[]>(preferences.preferred_content_types);
  const [preferredTopics, setPreferredTopics] = useState<string[]>(preferences.preferred_topic_ids);
  const [mutedTopics, setMutedTopics] = useState<string[]>(preferences.muted_topic_ids);
  const [mutedSources, setMutedSources] = useState<string[]>(preferences.muted_source_ids);
  const [defaultSort, setDefaultSort] = useState<"latest" | "top">(preferences.default_sort);
  const [hideMuted, setHideMuted] = useState(preferences.hide_muted);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggle<T>(list: T[], value: T): T[] {
    return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
  }

  function togglePreferredTopic(id: string) {
    setPreferredTopics((current) => toggle(current, id));
    setMutedTopics((current) => current.filter((entry) => entry !== id));
  }

  function toggleMutedTopic(id: string) {
    setMutedTopics((current) => toggle(current, id));
    setPreferredTopics((current) => current.filter((entry) => entry !== id));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: name.trim(),
          preferred_content_types: types,
          preferred_topic_ids: preferredTopics,
          muted_topic_ids: mutedTopics,
          muted_source_ids: mutedSources,
          default_sort: defaultSort,
          hide_muted: hideMuted,
        }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "Could not save preferences.");
      }
      toast.success("Preferences saved");
      router.refresh();
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "Could not save preferences.";
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={save} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div className="space-y-5">
        <section className="panel p-4 sm:p-5">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="display text-[19px] font-semibold tracking-[-0.02em]">Reading blend</h2>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">
                Preferred types and topics receive a small ranking boost. This never hides anything by itself.
              </p>
            </div>
            <Sparkles className="size-4 shrink-0 text-accent" aria-hidden />
          </div>

          <fieldset>
            <legend className="rule-label mb-2">Content types</legend>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {CONTENT_TYPES.map((type) => {
                const active = types.includes(type);
                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTypes((current) => toggle(current, type))}
                    className={cn(
                      "flex items-center gap-2 rounded-[6px] border px-2.5 py-2 text-left text-[12.5px] transition-colors",
                      active
                        ? "border-accent/45 bg-accent-soft font-medium text-accent"
                        : "border-line bg-surface text-ink-2 hover:border-line-strong hover:bg-surface-2",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-4 items-center justify-center rounded-[4px] border",
                        active ? "border-accent bg-accent text-accent-ink" : "border-line-strong",
                      )}
                      aria-hidden
                    >
                      {active && <Check className="size-3" />}
                    </span>
                    {CONTENT_TYPE_LABELS[type]}
                  </button>
                );
              })}
            </div>
            {types.length > 0 && (
              <button
                type="button"
                className="mt-2 text-[11px] text-muted hover:text-accent"
                onClick={() => setTypes([])}
              >
                Clear content-type boost
              </button>
            )}
          </fieldset>

          <fieldset className="mt-5">
            <legend className="rule-label mb-2">Preferred topics</legend>
            <div className="scroll-thin grid max-h-[280px] grid-cols-1 gap-0.5 overflow-y-auto pr-1 sm:grid-cols-2">
              {topics.map((topic) => {
                const active = preferredTopics.includes(topic.id);
                return (
                  <label
                    key={topic.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-[4px] px-1.5 py-1.5 text-[12.5px] transition-colors",
                      active ? "bg-accent-soft text-accent" : "text-ink-2 hover:bg-surface-2",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => togglePreferredTopic(topic.id)}
                      className="size-3.5 accent-[var(--accent)]"
                    />
                    <span className="min-w-0 flex-1 truncate">{topic.name}</span>
                    <span className="mono text-[9.5px] text-muted">{topic.count}</span>
                  </label>
                );
              })}
            </div>
            {preferredTopics.length > 0 && (
              <button
                type="button"
                className="mt-2 text-[11px] text-muted hover:text-accent"
                onClick={() => setPreferredTopics([])}
              >
                Clear preferred topics
              </button>
            )}
          </fieldset>
        </section>

        <section className="panel p-4 sm:p-5">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="display text-[19px] font-semibold tracking-[-0.02em]">Mute the noise</h2>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">
                Muted topics and sources disappear from the feed while &ldquo;hide muted&rdquo; is on.
              </p>
            </div>
            <VolumeX className="size-4 shrink-0 text-danger" aria-hidden />
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[6px] border border-line bg-surface-2/50 px-3 py-2.5">
            <span>
              <span className="block text-[13px] font-medium text-ink">Hide muted items in the feed</span>
              <span className="mt-0.5 block text-[11px] text-muted">
                Filters and direct links still work; this only changes the default feed query.
              </span>
            </span>
            <span className="relative inline-flex shrink-0">
              <input
                type="checkbox"
                checked={hideMuted}
                onChange={(event) => setHideMuted(event.target.checked)}
                className="peer sr-only"
              />
              <span
                className={cn(
                  "block h-5 w-9 rounded-full border transition-colors",
                  hideMuted ? "border-accent bg-accent" : "border-line-strong bg-surface-3",
                )}
                aria-hidden
              />
              <span
                className={cn(
                  "absolute top-[3px] left-[3px] size-3.5 rounded-full bg-white shadow transition-transform",
                  hideMuted && "translate-x-4",
                )}
                aria-hidden
              />
            </span>
          </label>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <fieldset>
              <legend className="rule-label mb-2">Muted topics</legend>
              <div className="scroll-thin max-h-52 space-y-0.5 overflow-y-auto pr-1">
                {topics.map((topic) => (
                  <label
                    key={topic.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-[4px] px-1.5 py-1 text-[12.5px]",
                      mutedTopics.includes(topic.id) ? "text-danger" : "text-ink-2 hover:bg-surface-2",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={mutedTopics.includes(topic.id)}
                      onChange={() => toggleMutedTopic(topic.id)}
                      className="size-3.5 accent-[var(--danger)]"
                    />
                    <span className="truncate">{topic.name}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="rule-label mb-2">Muted sources</legend>
              <div className="scroll-thin max-h-52 space-y-0.5 overflow-y-auto pr-1">
                {sources.map((source) => (
                  <label
                    key={source.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-[4px] px-1.5 py-1 text-[12.5px]",
                      mutedSources.includes(source.id) ? "text-danger" : "text-ink-2 hover:bg-surface-2",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={mutedSources.includes(source.id)}
                      onChange={() => setMutedSources((current) => toggle(current, source.id))}
                      className="size-3.5 accent-[var(--danger)]"
                    />
                    <span className="truncate">{source.name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </section>

        <section className="panel p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-muted" aria-hidden />
            <h2 className="display text-[19px] font-semibold tracking-[-0.02em]">Default order</h2>
          </div>
          <div className="segmented" role="group" aria-label="Default feed order">
            <button
              type="button"
              data-active={defaultSort === "latest"}
              onClick={() => setDefaultSort("latest")}
            >
              Latest first
            </button>
            <button
              type="button"
              data-active={defaultSort === "top"}
              onClick={() => setDefaultSort("top")}
            >
              Top signal first
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            This is the order used when you open the feed without choosing a sort. You can always switch
            order from the filter bar.
          </p>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-line bg-surface px-4 py-3">
          <p className="text-[11.5px] text-muted">
            {error ? <span className="text-danger">{error}</span> : "Changes apply to this account only."}
          </p>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? (
              <>
                <Loader2 className="size-3.5 animate-spin" aria-hidden /> Saving…
              </>
            ) : (
              <>
                <Save className="size-3.5" aria-hidden /> Save preferences
              </>
            )}
          </button>
        </div>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-[76px]">
        <div className="panel p-4">
          <p className="rule-label mb-2.5">Profile</p>
          <label htmlFor="displayName" className="field-label">
            Display name
          </label>
          <input
            id="displayName"
            name="displayName"
            className="input"
            value={name}
            minLength={2}
            maxLength={60}
            required
            onChange={(event) => setName(event.target.value)}
          />
          <p className="field-hint">Shown in the header and on your private desk.</p>

          <dl className="mt-4 space-y-2 border-t border-line pt-3 text-[11.5px]">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Email</dt>
              <dd className="mono max-w-[170px] truncate text-ink-2">{email}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Role</dt>
              <dd className="capitalize text-ink-2">{role}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Account</dt>
              <dd className="text-ink-2">Invite-only</dd>
            </div>
          </dl>
        </div>

        <div className="panel p-4">
          <p className="rule-label mb-2.5">Current blend</p>
          <dl className="space-y-2 text-[11.5px]">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Preferred types</dt>
              <dd className="mono text-ink-2">{types.length}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Preferred topics</dt>
              <dd className="mono text-ink-2">{preferredTopics.length}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Muted topics</dt>
              <dd className="mono text-ink-2">{mutedTopics.length}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Muted sources</dt>
              <dd className="mono text-ink-2">{mutedSources.length}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Hide muted</dt>
              <dd className="text-ink-2">{hideMuted ? "On" : "Off"}</dd>
            </div>
          </dl>
        </div>

        <p className="px-1 text-[10.5px] leading-relaxed text-muted">
          Preferences are stored server-side and scoped to your user ID. They never leave this Quasar
          instance.
        </p>
      </aside>
    </form>
  );
}
