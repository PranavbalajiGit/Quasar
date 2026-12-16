export class FetchError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "FetchError";
    this.status = status;
  }
}

export interface FetchOptions {
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
  init?: RequestInit;
  acceptStatuses?: number[];
}

const DEFAULT_HEADERS = {
  "User-Agent": "Quasar/0.1 (+https://github.com/PranavbalajiGit/Quasar; personal AI feed)",
  Accept: "application/json, application/xml, text/xml, application/atom+xml, text/html;q=0.8, */*;q=0.5",
  "Accept-Language": "en",
};

function backoff(attempt: number): number {
  const base = Math.min(5000, 400 * 2 ** attempt);
  return base + Math.floor(Math.random() * 250);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Bounded fetch with timeout, retry, and exponential backoff. Honors
 * Retry-After for 429/503 responses. Never logs request headers.
 */
export async function fetchText(url: string, options: FetchOptions = {}): Promise<string> {
  const {
    timeoutMs = 15_000,
    retries = Number(process.env.INGESTION_MAX_RETRIES ?? 2),
    headers = {},
    init = {},
    acceptStatuses = [],
  } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...init,
        headers: { ...DEFAULT_HEADERS, ...headers },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "follow",
      });

      if (response.ok || acceptStatuses.includes(response.status)) {
        return await response.text();
      }

      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt === retries) {
        throw new FetchError(`Request failed with status ${response.status}`, response.status);
      }

      const retryAfter = Number(response.headers.get("retry-after"));
      const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 8000) : backoff(attempt);
      await sleep(wait);
    } catch (error) {
      lastError = error;
      if (error instanceof FetchError && !(error.status === 429 || (error.status ?? 0) >= 500)) throw error;
      if (attempt === retries) break;
      await sleep(backoff(attempt));
    }
  }

  const message = lastError instanceof Error ? lastError.message : "Unknown fetch failure";
  throw new FetchError(`Unable to fetch source: ${message}`);
}

export async function fetchJson<T>(url: string, options: FetchOptions = {}): Promise<T> {
  const text = await fetchText(url, options);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new FetchError("Source returned invalid JSON");
  }
}
