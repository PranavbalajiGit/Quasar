import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { BrandMark } from "@/components/brand";

export const metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-12">
      <div className="w-full max-w-[460px]">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <span className="wordmark text-[20px]">Quasar</span>
        </div>
        <p className="rule-label mt-8">404 · off the desk</p>
        <h1 className="display mt-2 text-[32px] leading-[1.06] font-semibold tracking-[-0.035em]">
          This page is not in the index
        </h1>
        <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
          The item may have been removed, or the link is incomplete. Everything else is still on the desk.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Link href="/feed" className="btn btn-primary">
            <Compass className="size-3.5" aria-hidden />
            Open the feed
          </Link>
          <Link href="/bookmarks" className="btn btn-outline">
            <ArrowLeft className="size-3.5" aria-hidden />
            Bookmarks
          </Link>
        </div>
      </div>
    </main>
  );
}
