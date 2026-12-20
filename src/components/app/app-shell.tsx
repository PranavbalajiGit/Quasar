"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AppSidebar, type SidebarData } from "./sidebar";
import { AppHeader } from "./header";

export interface AppUser {
  displayName: string;
  email: string;
  role: "admin" | "user";
}

export function AppShell({
  user,
  data,
  children,
}: {
  user: AppUser;
  data: SidebarData;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[276px_minmax(0,1fr)]">
      <AppSidebar
        user={user}
        data={data}
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />
      <div className="flex min-h-dvh min-w-0 flex-col">
        <AppHeader user={user} menuOpen={mobileOpen} onOpenMenu={() => setMobileOpen(true)} />
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="border-t border-line px-5 py-6 sm:px-8 lg:px-10">
          <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
            <p className="mono">
              Quasar · private AI intelligence desk ·{" "}
              <span className="text-ink-2">{data.stats.totalItems}</span> items tracked
            </p>
            <p className="mono">
              Invite-only · {data.stats.enabledSources}/{data.stats.totalSources} sources live
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
