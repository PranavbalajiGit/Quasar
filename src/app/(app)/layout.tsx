import { AppShell } from "@/components/app/app-shell";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getFeedStats } from "@/lib/feed";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const stats = getFeedStats(getDb(), user.id);

  return (
    <AppShell
      user={{ displayName: user.displayName, email: user.email, role: user.role }}
      data={{
        stats,
        topics: stats.topics,
        sources: stats.sources,
      }}
    >
      {children}
    </AppShell>
  );
}
