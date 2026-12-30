"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Code2,
  ImagePlus,
  Linkedin,
  Loader2,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Developer } from "@/types";
import { cn } from "@/lib/utils";
import { DeveloperPortrait } from "@/components/developers/developer-portrait";

async function errorMessage(response: Response, fallback: string): Promise<string> {
  const data = (await response.json().catch(() => null)) as { error?: string } | null;
  return data?.error || fallback;
}

function DeveloperAdminCard({ developer }: { developer: Developer }) {
  const router = useRouter();
  const [name, setName] = useState(developer.name);
  const [roleTitle, setRoleTitle] = useState(developer.role_title);
  const [bio, setBio] = useState(developer.bio);
  const [linkedinUrl, setLinkedinUrl] = useState(developer.linkedin_url);
  const [file, setFile] = useState<File | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  function updateObjectUrl(nextFile: File | null) {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const nextUrl = nextFile ? URL.createObjectURL(nextFile) : null;
    objectUrlRef.current = nextUrl;
    setObjectUrl(nextUrl);
    setFile(nextFile);
  }

  useEffect(() => {
    setName(developer.name);
    setRoleTitle(developer.role_title);
    setBio(developer.bio);
    setLinkedinUrl(developer.linkedin_url);
    setRemovePhoto(false);
    updateObjectUrl(null);
  }, [developer.id, developer.updated_at, developer.name, developer.role_title, developer.bio, developer.linkedin_url]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  const previewUrl = objectUrl ?? (!removePhoto ? developer.photo_url : null);
  const previewName = name.trim() || developer.name;

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const base = `/api/admin/developers/${encodeURIComponent(developer.id)}`;
      const detailsRes = await fetch(base, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          roleTitle: roleTitle.trim(),
          bio: bio.trim(),
          linkedinUrl: linkedinUrl.trim(),
        }),
      });
      if (!detailsRes.ok) {
        throw new Error(await errorMessage(detailsRes, "Could not save developer details."));
      }

      if (file) {
        const form = new FormData();
        form.set("photo", file);
        const photoRes = await fetch(`${base}/photo`, { method: "POST", body: form });
        if (!photoRes.ok) {
          throw new Error(await errorMessage(photoRes, "Details saved, but the photo upload failed."));
        }
      } else if (removePhoto && developer.has_photo) {
        const form = new FormData();
        form.set("action", "remove");
        const photoRes = await fetch(`${base}/photo`, { method: "POST", body: form });
        if (!photoRes.ok) {
          throw new Error(await errorMessage(photoRes, "Details saved, but removing the photo failed."));
        }
      }

      toast.success(`${previewName} updated`);
      router.refresh();
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "Could not update developer.";
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  const idPrefix = `dev-admin-${developer.id}`;

  return (
    <form
      onSubmit={save}
      className="rounded-[var(--radius-sm)] border border-line bg-paper p-4"
      aria-label={`Edit developer ${developer.name}`}
    >
      <div className="flex items-start gap-3.5">
        <div className="w-28 shrink-0 sm:w-32">
          <DeveloperPortrait name={previewName} photoUrl={previewUrl} compact />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "tag !py-0.5 !text-[10px]",
                previewUrl ? "border-success/40 text-success" : "border-dashed text-muted",
              )}
            >
              {previewUrl ? (file ? "New photo selected" : "Photo set") : "Placeholder portrait"}
            </span>
            {removePhoto && !objectUrl && (
              <span className="mono text-[10px] text-danger">will remove on save</span>
            )}
          </div>
          <p className="mt-2 truncate text-[13.5px] font-semibold text-ink">{previewName}</p>
          <p className="mono mt-0.5 truncate text-[10.5px] text-muted">{roleTitle || "Developer"}</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {developer.has_photo && (
              <button
                type="button"
                className="btn btn-ghost !h-7 !min-h-7 !px-2 !text-[11px]"
                onClick={() => setRemovePhoto((value) => !value)}
                aria-pressed={removePhoto}
                disabled={pending}
              >
                {removePhoto ? <X className="size-3" aria-hidden /> : <Trash2 className="size-3" aria-hidden />}
                {removePhoto ? "Keep photo" : "Remove photo"}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-3">
        <div>
          <label htmlFor={`${idPrefix}-name`} className="field-label">
            Name
          </label>
          <input
            id={`${idPrefix}-name`}
            type="text"
            className="input !py-2 !text-[13px]"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            minLength={2}
            maxLength={120}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${idPrefix}-role`} className="field-label">
              Role / title
            </label>
            <input
              id={`${idPrefix}-role`}
              type="text"
              className="input !py-2 !text-[13px]"
              value={roleTitle}
              onChange={(event) => setRoleTitle(event.target.value)}
              maxLength={80}
              placeholder="Developer"
            />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-linkedin`} className="field-label">
              LinkedIn URL
            </label>
            <div className="relative">
              <Linkedin
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                id={`${idPrefix}-linkedin`}
                type="url"
                className="input !py-2 !pl-8 !text-[12.5px]"
                value={linkedinUrl}
                onChange={(event) => setLinkedinUrl(event.target.value)}
                required
                maxLength={500}
                placeholder="https://www.linkedin.com/in/..."
              />
            </div>
          </div>
        </div>

        <div>
          <label htmlFor={`${idPrefix}-bio`} className="field-label">
            Short bio <span className="font-normal text-muted">(optional)</span>
          </label>
          <textarea
            id={`${idPrefix}-bio`}
            className="textarea !text-[13px]"
            rows={2}
            maxLength={500}
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder="A sentence or two about what they built."
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-photo`} className="field-label">
            Portrait photo
          </label>
          <div className="relative">
            <ImagePlus
              className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-muted"
              aria-hidden
            />
            <input
              id={`${idPrefix}-photo`}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={pending}
              onChange={(event) => {
                const next = event.target.files?.[0] ?? null;
                updateObjectUrl(next);
                if (next) setRemovePhoto(false);
              }}
              className="input !py-1.5 !pl-8 !text-[12px] file:mr-3 file:rounded file:border-0 file:bg-accent-soft file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-accent disabled:opacity-55"
            />
          </div>
          <p className="field-hint">JPEG, PNG, WebP, or GIF · up to 5 MB. Preview shown above before saving.</p>
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-[6px] border border-danger/30 bg-danger/5 px-3 py-2 text-[12px] text-danger" role="alert">
          {error}
        </p>
      )}

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3">
        <p className="text-[11px] text-muted">Saves to the live Developers page.</p>
        <button type="submit" className="btn btn-primary !text-[12.5px]" disabled={pending}>
          {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Save className="size-3.5" aria-hidden />}
          {pending ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}

export function DevelopersAdmin({ initialDevelopers }: { initialDevelopers: Developer[] }) {
  return (
    <section id="developers" className="panel scroll-mt-24 p-4 sm:p-5" aria-labelledby="developers-admin-heading">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[7px] border border-line bg-paper">
            <Code2 className="size-4 text-accent" aria-hidden />
          </span>
          <div>
            <h2 id="developers-admin-heading" className="display text-[19px] font-semibold tracking-[-0.02em]">
              Developer directory
            </h2>
            <p className="mt-1 max-w-[68ch] text-[12px] leading-relaxed text-muted">
              Edit the names, roles, bios, and LinkedIn links shown on the Developers page, and upload
              portrait photos. Readers can only view the directory.
            </p>
          </div>
        </div>
        <Link href="/developers" className="btn btn-outline shrink-0 !text-[12px]">
          View page
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      {initialDevelopers.length === 0 ? (
        <p className="text-[12.5px] text-muted">No developer records found.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {initialDevelopers.map((developer) => (
            <DeveloperAdminCard key={developer.id} developer={developer} />
          ))}
        </div>
      )}
    </section>
  );
}
