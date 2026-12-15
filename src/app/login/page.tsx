import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Fingerprint, Radar, Search, ShieldCheck } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";
import { BrandMark } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { getSessionUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Sign in" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function safeNext(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/api")) return "/feed";
  return raw;
}

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await getSessionUser();
  if (user) redirect("/feed");
  const params = await searchParams;
  const showDemo = process.env.NODE_ENV !== "production" && process.env.APP_ENV !== "production";

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.06fr_0.94fr]">
      <section className="relative hidden overflow-hidden bg-[#0d1410] text-[#eef1ea] lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute inset-0 opacity-[0.35]" aria-hidden>
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_12%,rgba(39,73,216,0.34),transparent_34%),radial-gradient(circle_at_82%_78%,rgba(217,138,31,0.14),transparent_36%)]" />
          <div className="absolute inset-0 bg-[linear-gradient(rgba(238,241,234,0.055)_1px,transparent_1px),linear-gradient(90deg,rgba(238,241,234,0.055)_1px,transparent_1px)] bg-[size:56px_56px]" />
        </div>

        <div className="relative p-10 xl:p-14">
          <div className="flex items-center gap-3">
            <BrandMark className="bg-[#93a5ff] text-[#0b0f1a]" />
            <span className="flex flex-col leading-none">
              <span className="wordmark text-[25px]">Quasar</span>
              <span className="mt-1 text-[9px] tracking-[0.18em] text-[#9aa69c] uppercase">Private intelligence</span>
            </span>
          </div>

          <div className="relative mt-24 max-w-[520px] xl:mt-32">
            <div className="pointer-events-none absolute -top-24 -right-16 hidden size-72 xl:block" aria-hidden>
              <div className="absolute inset-0 rounded-full border border-[#93a5ff]/20" />
              <div className="absolute inset-7 rounded-full border border-[#93a5ff]/15" />
              <div className="absolute inset-16 rounded-full border border-[#93a5ff]/10" />
              <div className="absolute top-5 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-[#93a5ff]" />
              <div className="absolute top-1/2 right-8 size-1 rounded-full bg-[#f0b45b]" />
              <div className="absolute bottom-11 left-16 size-1 rounded-full bg-[#5ed6c4]" />
              <div className="absolute inset-0 bg-[conic-gradient(from_210deg,transparent_0deg,rgba(147,165,255,0.16)_40deg,transparent_90deg)] rounded-full" />
            </div>
            <p className="mono text-[10px] tracking-[0.16em] text-[#93a5ff] uppercase">AI research newsroom</p>
            <h1 className="display mt-4 text-[46px] leading-[0.98] font-semibold tracking-[-0.045em] text-balance xl:text-[58px]">
              Signal, not noise.
            </h1>
            <p className="mt-6 max-w-[44ch] text-[15px] leading-[1.7] text-[#b9c4ba]">
              A private desk for papers, models, repositories, datasets, tools, and the stories that
              matter — collected from independent sources, deduplicated, and ranked for attention.
            </p>
          </div>
        </div>

        <div className="relative border-t border-white/10 p-10 xl:p-14">
          <div className="grid gap-5 sm:grid-cols-3">
            <div>
              <Radar className="size-4 text-[#93a5ff]" strokeWidth={1.7} aria-hidden />
              <p className="mt-2 text-[12px] font-semibold">Independent adapters</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#8d9a8f]">One source failing never breaks the desk.</p>
            </div>
            <div>
              <Search className="size-4 text-[#93a5ff]" strokeWidth={1.7} aria-hidden />
              <p className="mt-2 text-[12px] font-semibold">Search the whole desk</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#8d9a8f]">Titles, summaries, topics, authors, sources.</p>
            </div>
            <div>
              <ShieldCheck className="size-4 text-[#93a5ff]" strokeWidth={1.7} aria-hidden />
              <p className="mt-2 text-[12px] font-semibold">Private by design</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#8d9a8f]">Invite-only, ten seats, no public registration.</p>
            </div>
          </div>
          <p className="mono mt-8 text-[9.5px] tracking-[0.1em] text-[#6f7c71] uppercase">
            Quasar · intelligence without the feed fatigue
          </p>
        </div>
      </section>

      <section className="relative flex min-h-dvh flex-col bg-paper">
        <div className="flex items-center justify-between px-5 py-4 sm:px-8">
          <div className="flex items-center gap-2 lg:hidden">
            <BrandMark className="size-7 rounded-[8px]" />
            <span className="wordmark text-[19px]">Quasar</span>
          </div>
          <span className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-muted">
            <Fingerprint className="size-3 text-accent" aria-hidden /> Invite only
          </span>
          <ThemeToggle />
        </div>

        <div className="flex flex-1 items-center justify-center px-5 pb-12 sm:px-8">
          <div className="w-full max-w-[390px]">
            <p className="rule-label">Welcome back</p>
            <h2 className="display mt-2 text-[31px] leading-[1.05] font-semibold tracking-[-0.035em]">
              Sign in to the desk
            </h2>
            <p className="mt-2.5 text-[13px] leading-relaxed text-muted">
              Your bookmarks, reading state, and preferences are tied to your private account.
            </p>

            <div className="mt-7">
              <LoginForm next={safeNext(params.next)} showDemo={showDemo} />
            </div>

            <div className="mt-7 flex items-center justify-between gap-3 border-t border-line pt-4 text-[11px] text-muted">
              <span>New here?</span>
              <Link href="/login" className="link-underline inline-flex items-center gap-1 text-ink-2">
                Ask an admin for an invite <ArrowUpRight className="size-3" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
