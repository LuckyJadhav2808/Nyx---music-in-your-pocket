export class ApiError extends Error {
  code?: string;
  data?: unknown;
  constructor(message: string, code?: string, data?: unknown) {
    super(message);
    this.code = code;
    this.data = data;
  }
}

const controllers = new Map<string, AbortController>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Opts = { key?: string; signal?: AbortSignal; retries?: number };

/** Single client fetch wrapper: ok-checks, retries once, aborts stale keyed requests, human errors. */
export async function api<T = Record<string, unknown>>(
  path: string,
  params: Record<string, string | number | undefined> = {},
  opts: Opts = {},
): Promise<T & { ok: true }> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") qs.set(k, String(v));
  const url = `${path}${qs.toString() ? "?" + qs.toString() : ""}`;
  let ctrl: AbortController | undefined;
  if (opts.key) {
    controllers.get(opts.key)?.abort();
    ctrl = new AbortController();
    controllers.set(opts.key, ctrl);
  }
  const signal = ctrl?.signal ?? opts.signal;
  const attempts = (opts.retries ?? 1) + 1;
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { signal });
      let json: { ok?: boolean; error?: string; code?: string } | null = null;
      try {
        json = await res.json();
      } catch {
        json = null;
      }
      if (!json) throw new ApiError("Something went wrong reaching Nyx. Try again in a moment.", "bad_response");
      if (!res.ok || !json.ok) {
        const err = new ApiError(json.error || "That didn't work. Please try again.", json.code, json);
        if (res.status >= 400 && res.status < 500 && res.status !== 429) throw Object.assign(err, { fatal: true });
        throw err;
      }
      if (opts.key && controllers.get(opts.key) === ctrl) controllers.delete(opts.key);
      return json as T & { ok: true };
    } catch (e) {
      lastErr = e;
      if ((e as Error).name === "AbortError") throw e;
      if ((e as { fatal?: boolean }).fatal) break;
      if (i < attempts - 1) await sleep(450 * (i + 1));
    }
  }
  if (lastErr instanceof ApiError) throw lastErr;
  throw new ApiError(
    typeof navigator !== "undefined" && !navigator.onLine
      ? "You're offline. Your library still works — playback needs internet."
      : "Couldn't reach the server. Check your connection and retry.",
    "network",
  );
}

export const isAbort = (e: unknown) => (e as Error)?.name === "AbortError";
