const DEFAULT_UA =
  "KOLAccountabilityTracker/1.0 (+https://github.com; public market research)";

export class HttpError extends Error {
  status: number;
  url: string;

  constructor(status: number, url: string, message: string) {
    super(message);
    this.status = status;
    this.url = url;
  }
}

type FetchOpts = {
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
  method?: string;
  body?: string;
  accept?: string;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchText(url: string, opts: FetchOpts = {}): Promise<string> {
  const timeoutMs = opts.timeoutMs ?? 12000;
  const retries = opts.retries ?? 2;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: opts.method ?? "GET",
        headers: {
          Accept: opts.accept ?? "application/json, text/html;q=0.9, */*;q=0.8",
          "User-Agent": DEFAULT_UA,
          ...opts.headers,
        },
        body: opts.body,
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.status === 429 || response.status === 403 || response.status >= 500) {
        lastError = new HttpError(response.status, url, `HTTP ${response.status} from ${url}`);
        if (attempt < retries) {
          await sleep(700 * 2 ** attempt);
          continue;
        }
        throw lastError;
      }

      if (!response.ok) {
        throw new HttpError(response.status, url, `HTTP ${response.status} from ${url}`);
      }

      return await response.text();
    } catch (error) {
      lastError = error;
      if (error instanceof HttpError && error.status < 500 && error.status !== 429) {
        throw error;
      }
      if (attempt < retries) {
        await sleep(400 * 2 ** attempt);
        continue;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`Request failed for ${url}`);
}

export async function fetchJson<T>(url: string, opts: FetchOpts = {}): Promise<T> {
  const text = await fetchText(url, { ...opts, accept: "application/json" });
  return JSON.parse(text) as T;
}

export async function fetchJsonAllow404<T>(
  url: string,
  opts: FetchOpts = {},
): Promise<T | null> {
  try {
    return await fetchJson<T>(url, opts);
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return null;
    throw error;
  }
}

export async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;

  async function run(): Promise<void> {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  }

  const runners = Array.from({ length: Math.min(concurrency, items.length) }, () => run());
  await Promise.all(runners);
  return results;
}
