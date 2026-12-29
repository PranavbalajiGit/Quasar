import Link from "next/link";
import { BookOpenCheck, Code2, LockKeyhole, Settings2 } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { DeveloperCard } from "@/components/developers/developer-card";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listDevelopers } from "@/lib/developers";

export const dynamic = "force-dynamic";

export const metadata = { title: "Developers" };

export default async function DevelopersPage() {
  const user = await requireUser();
  const developers = listDevelopers(getDb());
  const isAdmin = user.role === "admin";

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
      <PageHeader
        kicker="Credits"
        title="Developers"
        description="The people behind Quasar. Browse who built this intelligence desk and connect with them on LinkedIn."
        meta={
          <>
            <span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted">
              {isAdmin ? (
                <Code2 className="size-3.5 text-accent" aria-hidden />
              ) : (
                <LockKeyhole className="size-3 text-muted" aria-hidden />
              )}
              {isAdmin
                ? "Admin view · edit details and portraits in Admin"
                : "Read-only directory · managed by administrators"}
            </span>
            <span className="text-line-strong" aria-hidden>
              ·
            </span>
            <span className="mono text-[11px] text-muted">{developers.length} developers</span>
          </>
        }
        actions={
          isAdmin ? (
            <Link href="/admin#developers" className="btn btn-outline">
              <Settings2 className="size-3.5" aria-hidden />
              Edit in Admin
            </Link>
          ) : (
            <Link href="/feed" className="btn btn-ghost">
              Back to the feed
            </Link>
          )
        }
      />

      {developers.length > 0 ? (
        <div className="grid max-w-[980px] gap-6 md:grid-cols-2">
          {developers.map((developer, index) => (
            <DeveloperCard key={developer.id} developer={developer} index={index} />
          ))}
        </div>
      ) : (
        <div className="panel max-w-[640px] p-8 text-center">
          <Code2 className="mx-auto size-6 text-muted" aria-hidden />
          <p className="mt-3 text-[15px] font-semibold text-ink">No developer profiles yet</p>
          <p className="mt-1 text-[12.5px] text-muted">An administrator will add profiles soon.</p>
        </div>
      )}

      <section className="mt-8 flex max-w-[980px] flex-col gap-3 rounded-[var(--radius-md)] border border-line bg-surface px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <BookOpenCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          <div>
            <p className="text-[12.5px] font-semibold text-ink">
              {isAdmin ? "Only administrators can edit this section" : "Read-only for readers"}
            </p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
              {isAdmin
                ? "Update names, roles, bios, LinkedIn links, and portrait photos from the Admin desk."
                : "You can read these profiles and open LinkedIn links. Only an administrator can edit details or update portraits."}
            </p>
          </div>
        </div>
        {isAdmin && (
          <Link href="/admin#developers" className="btn btn-ghost shrink-0 self-start !text-[12px] sm:self-auto">
            Open Admin controls
          </Link>
        )}
      </section>
    </div>
  );
}
