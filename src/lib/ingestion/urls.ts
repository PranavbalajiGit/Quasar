const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "igshid",
  "mc_cid",
  "mc_eid",
  "ref",
  "ref_src",
  "source",
  "spm",
]);

/** Remove tracking noise so the same story from two feeds dedupes. */
function isTrackingParam(key: string): boolean {
  const lower = key.toLowerCase();
  return lower.startsWith("utm_") || TRACKING_PARAMS.has(lower);
}

export function canonicalizeUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return raw.trim();
  }

  url.protocol = "https:";
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  if (url.port === "80" || url.port === "443") url.port = "";
  url.hash = "";

  for (const key of [...url.searchParams.keys()]) {
    if (isTrackingParam(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();

  let pathname = url.pathname.replace(/\/{2,}/g, "/");
  if (pathname !== "/") pathname = pathname.replace(/\/+$/, "");

  // arXiv: /pdf/<id>.pdf and versioned abs URLs all canonicalize to the abs page.
  if (url.hostname === "arxiv.org") {
    const match = pathname.match(/^\/(?:abs|pdf)\/([a-z-]+\/\d{7}|\d{4}\.\d{4,5})(?:v\d+)?(?:\.pdf)?$/i);
    if (match) {
      pathname = `/abs/${match[1]}`;
      url.search = "";
    }
  }

  // GitHub repository URLs: strip trailing .git, but keep releases/tree paths.
  if (url.hostname === "github.com") {
    pathname = pathname.replace(/\.git$/i, "");
  }

  // Strip common Medium/Substack tracking path suffixes.
  pathname = pathname.replace(/\/amp$/i, "");

  url.pathname = pathname === "" ? "/" : pathname;
  return url.toString();
}

/** Normalize a title for near-duplicate comparison. */
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\b(the|a|an|of|for|and|to|in|on|with|is|are|how|why)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isSameStoryDate(a: string | Date, b: string | Date, windowHours = 48): boolean {
  const left = new Date(a).getTime();
  const right = new Date(b).getTime();
  if (Number.isNaN(left) || Number.isNaN(right)) return false;
  return Math.abs(left - right) <= windowHours * 3_600_000;
}

/** Stable external id fallback when a feed only supplies a URL. */
export function fallbackExternalId(sourceKey: string, canonicalUrl: string): string {
  return `${sourceKey}:${canonicalUrl}`;
}
