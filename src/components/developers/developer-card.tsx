import { ArrowUpRight, Linkedin } from "lucide-react";
import type { Developer } from "@/types";
import { DeveloperPortrait } from "./developer-portrait";

export function DeveloperCard({ developer, index }: { developer: Developer; index: number }) {
  return (
    <article className="panel flex flex-col overflow-hidden">
      <div className="p-4 pb-0 sm:p-5 sm:pb-0">
        <DeveloperPortrait name={developer.name} photoUrl={developer.photo_url} />
      </div>
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <p className="mono text-[10px] tracking-[0.14em] text-muted uppercase">
            Developer {String(index + 1).padStart(2, "0")}
          </p>
          <span className="tag !py-0.5 !text-[10.5px]">{developer.role_title || "Developer"}</span>
        </div>
        <h2 className="display mt-2.5 text-[24px] leading-tight font-semibold tracking-[-0.02em] text-ink">
          {developer.name}
        </h2>
        {developer.bio && (
          <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-2">{developer.bio}</p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-2.5 pt-1">
          <a
            href={developer.linkedin_url}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-outline"
            aria-label={`View ${developer.name} on LinkedIn (opens in a new tab)`}
          >
            <Linkedin className="size-4" aria-hidden />
            LinkedIn
            <ArrowUpRight className="size-3.5 text-muted" aria-hidden />
          </a>
        </div>
      </div>
    </article>
  );
}
