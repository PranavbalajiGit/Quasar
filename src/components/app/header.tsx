"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ChevronDown,
  Code2,
  Loader2,
  LogOut,
  Menu,
  Search,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import { BrandMark } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { initials, cn } from "@/lib/utils";
import type { AppUser } from "./app-shell";

function contextLabel(pathname: string): { kicker: string; label: string } {
  if (pathname.startsWith("/admin")) return { kicker: "Operations", label: "Admin" };
  if (pathname.startsWith("/preferences")) return { kicker: "Your desk", label: "Preferences" };
  if (pathname.startsWith("/developers")) return { kicker: "Credits", label: "Developers" };
  if (pathname === "/bookmarks") return { kicker: "Saved", label: "Bookmarks" };
  if (pathname.startsWith("/items/")) return { kicker: "Brief", label: "Item detail" };
  return { kicker: "Private desk", label: "The feed" };
}

export function AppHeader({
  user,
  menuOpen,
  onOpenMenu,
}: {
  user: AppUser;
  menuOpen: boolean;
  onOpenMenu: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const query = params.get("q") ?? "";
  const context = contextLabel(pathname);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setUserMenuOpen(false);
  }, [pathname, params]);

  useEffect(() => {
    if (!userMenuOpen) return;
    function onPointer(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setUserMenuOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setUserMenuOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [userMenuOpen]);

  async function signOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Even if the request fails, the local navigation below is the useful path.
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  const searchAction = pathname === "/bookmarks" ? "/bookmarks" : "/feed";

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center gap-x-3 gap-y-2.5 px-4 py-2.5 sm:px-8 lg:px-10">
        <button
          type="button"
          className="icon-btn lg:hidden"
          onClick={onOpenMenu}
          aria-label="Open navigation"
          aria-controls="app-sidebar"
          aria-expanded={menuOpen}
        >
          <Menu className="size-[18px]" aria-hidden />
        </button>

        <Link href="/feed" className="flex items-center gap-2 lg:hidden" aria-label="Quasar feed">
          <BrandMark className="size-7 rounded-[8px]" />
          <span className="wordmark text-[18px]">Quasar</span>
        </Link>

        <div className="hidden min-w-[118px] leading-tight lg:block">
          <p className="mono text-[9.5px] tracking-[0.12em] text-muted uppercase">{context.kicker}</p>
          <p className="display text-[15px] font-semibold tracking-tight text-ink">{context.label}</p>
        </div>

        <form
          action={searchAction}
          method="get"
          role="search"
          className="order-last w-full min-w-0 lg:order-none lg:w-auto lg:flex-1 lg:max-w-[460px]"
        >
          <label htmlFor="global-search" className="sr-only">
            Search the feed
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-[15px] -translate-y-1/2 text-muted"
              aria-hidden
            />
            <input
              key={query}
              id="global-search"
              name="q"
              type="search"
              defaultValue={query}
              maxLength={120}
              placeholder="Search titles, summaries, authors, topics…"
              className="input h-9 !rounded-[7px] bg-surface pl-9 text-[13px]"
              autoComplete="off"
            />
            <span className="mono pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[9px] text-muted sm:block">
              enter
            </span>
          </div>
        </form>

        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              className={cn(
                "flex items-center gap-2 rounded-[7px] border border-transparent py-1 pr-1.5 pl-1 transition-colors hover:border-line hover:bg-surface-2",
                userMenuOpen && "border-line bg-surface-2",
              )}
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              onClick={() => setUserMenuOpen((value) => !value)}
            >
              <span className="flex size-7 items-center justify-center rounded-full bg-accent-soft font-display text-[11px] font-bold text-accent">
                {initials(user.displayName)}
              </span>
              <span className="hidden text-left leading-tight xl:block">
                <span className="block max-w-[120px] truncate text-[12px] font-semibold text-ink">
                  {user.displayName}
                </span>
                <span className="mono block text-[9px] tracking-wide text-muted uppercase">
                  {user.role}
                </span>
              </span>
              <ChevronDown className="size-3.5 text-muted" aria-hidden />
            </button>

            {userMenuOpen && (
              <div
                role="menu"
                className="panel absolute top-full right-0 z-50 mt-1.5 w-60 animate-rise p-1 shadow-soft"
              >
                <div className="border-b border-line px-2.5 py-2">
                  <p className="truncate text-[13px] font-semibold text-ink">{user.displayName}</p>
                  <p className="mono mt-0.5 truncate text-[10.5px] text-muted">{user.email}</p>
                </div>
                <div className="py-1">
                  <Link
                    href="/preferences"
                    role="menuitem"
                    className="flex items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-[13px] text-ink-2 hover:bg-surface-2 hover:text-ink"
                  >
                    <Settings2 className="size-3.5" aria-hidden /> Preferences
                  </Link>
                  <Link
                    href="/developers"
                    role="menuitem"
                    className="flex items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-[13px] text-ink-2 hover:bg-surface-2 hover:text-ink"
                  >
                    <Code2 className="size-3.5" aria-hidden /> Developers
                  </Link>
                  {user.role === "admin" && (
                    <Link
                      href="/admin"
                      role="menuitem"
                      className="flex items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-[13px] text-ink-2 hover:bg-surface-2 hover:text-ink"
                    >
                      <ShieldCheck className="size-3.5" aria-hidden /> Admin desk
                    </Link>
                  )}
                </div>
                <div className="border-t border-line pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={signOut}
                    disabled={signingOut}
                    className="flex w-full items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-left text-[13px] text-ink-2 hover:bg-surface-2 hover:text-danger disabled:opacity-60"
                  >
                    {signingOut ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    ) : (
                      <LogOut className="size-3.5" aria-hidden />
                    )}
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
