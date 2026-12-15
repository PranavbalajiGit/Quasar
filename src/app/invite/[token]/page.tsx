import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, BadgeCheck, Clock3, ShieldAlert } from "lucide-react";
import { InviteForm } from "@/components/auth/invite-form";
import { BrandMark } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getInviteByToken } from "@/lib/user-data";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata = { title: "Accept invite" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const user = await getSessionUser();
  if (user) redirect("/feed");
  const { token } = await params;
  const invite = token ? getInviteByToken(getDb(), token) : undefined;
  const expired = invite ? new Date(invite.expires_at).getTime() < Date.now() : false;
  const usable = Boolean(invite && !invite.accepted_at && !expired);

  return (
    <main className="relative min-h-dvh overflow-hidden bg-paper">
      <div className="pointer-events-none absolute inset-0 page-dots opacity-35" aria-hidden />
      <div className="pointer-events-none absolute -top-24 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-accent-soft blur-3xl opacity-60 dark:opacity-25" aria-hidden />

      <div className="relative mx-auto flex min-h-dvh w-full max-w-[560px] flex-col px-5 py-5 sm:px-8">
        <div className="flex items-center justify-between">
          <Link href="/login" className="flex items-center gap-2.5" aria-label="Quasar sign in">
            <BrandMark />
            <span className="wordmark text-[21px]">Quasar</span>
          </Link>
          <ThemeToggle />
        </div>

        <div className="flex flex-1 items-center py-10">
          <div className="w-full rounded-[var(--radius-lg)] border border-line bg-surface p-6 shadow-soft sm:p-8">
            {usable && invite ? (
              <>
                <div className="mb-6">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/8 px-2.5 py-1 text-[10.5px] font-medium text-success">
                    <BadgeCheck className="size-3" aria-hidden /> Valid invite
                  </span>
                  <h1 className="display mt-3 text-[30px] leading-[1.06] font-semibold tracking-[-0.035em]">
                    Take your seat at the desk
                  </h1>
                  <p className="mt-2 text-[13px] leading-relaxed text-muted">
                    Set the name and password you will use on this private Quasar instance. The invite is
                    single-use.
                  </p>
                  <p className="mono mt-3 flex items-center gap-1.5 text-[10.5px] text-muted">
                    <Clock3 className="size-3" aria-hidden /> Expires {formatDateTime(invite.expires_at)}
                  </p>
                </div>
                <InviteForm token={token} email={invite.email} />
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-danger/30 bg-danger/8 px-2.5 py-1 text-[10.5px] font-medium text-danger">
                  <ShieldAlert className="size-3" aria-hidden /> Invite not usable
                </span>
                <h1 className="display mt-3 text-[29px] leading-[1.06] font-semibold tracking-[-0.035em]">
                  This invite cannot be used
                </h1>
                <p className="mt-2.5 text-[13px] leading-relaxed text-muted">
                  {!invite
                    ? "The link is not valid. Check that you copied the whole link, or ask an admin for a fresh invite."
                    : invite.accepted_at
                      ? "This invite has already been accepted. Sign in with the account you created."
                      : "This invite has expired. Ask an admin to issue a new one."}
                </p>
                <div className="mt-6 flex flex-wrap gap-2">
                  <Link href="/login" className="btn btn-primary">
                    <ArrowLeft className="size-3.5" aria-hidden /> Back to sign in
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>

        <p className="pb-2 text-center text-[11px] text-muted">
          Invite-only access · maximum ten seats · no public registration
        </p>
      </div>
    </main>
  );
}
