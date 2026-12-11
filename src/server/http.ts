import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

/* ---------- LRU with TTL ---------- */
export class LRU<V> {
  private m = new Map<string, { v: V; exp: number }>();
  constructor(private max = 200, private ttl = 10 * 60_000) {}
  get(k: string): V | undefined {
    const e = this.m.get(k);
    if (!e) return undefined;
    if (e.exp < Date.now()) {
      this.m.delete(k);
      return undefined;
    }
    this.m.delete(k);
    this.m.set(k, e);
    return e.v;
  }
  set(k: string, v: V, ttl = this.ttl) {
    this.m.delete(k);
    this.m.set(k, { v, exp: Date.now() + ttl });
    if (this.m.size > this.max) this.m.delete(this.m.keys().next().value as string);
  }
}

/* ---------- responses ---------- */
export const CACHE_OK = "public, s-maxage=300, stale-while-revalidate=3600";
export function okJson(data: Record<string, unknown>, cache: string | null = CACHE_OK) {
  return NextResponse.json({ ok: true, ...data }, { headers: { "Cache-Control": cache ?? "no-store" } });
}
export function failJson(error: string, status = 400, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, error, ...extra }, { status, headers: { "Cache-Control": "no-store" } });
}

export function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(fallback), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      () => {
        clearTimeout(t);
        resolve(fallback);
      },
    );
  });
}

/* ---------- lenient rate limit (~300/min/IP) ---------- */
const hits = new Map<string, { n: number; reset: number }>();
function limited(req: NextRequest) {
  if (process.env.RATE_LIMIT === "off" || process.env.NODE_ENV === "test") return false;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const e = hits.get(ip);
  if (!e || e.reset < now) {
    hits.set(ip, { n: 1, reset: now + 60_000 });
    if (hits.size > 5000) hits.clear();
    return false;
  }
  e.n++;
  return e.n > 300;
}

/* ---------- SSRF-safe URL parsing ---------- */
const HOSTS = new Set([
  "open.spotify.com",
  "spotify.com",
  "www.spotify.com",
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
]);
export function parseAllowedUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!HOSTS.has(u.hostname.toLowerCase())) return null;
    if (u.username || u.password) return null;
    return u;
  } catch {
    return null;
  }
}

/** Wrap a handler: rate limit, zod validation, try/catch → always JSON. */
export function route<T extends z.ZodTypeAny>(schema: T, fn: (q: z.infer<T>, req: NextRequest) => Promise<NextResponse>) {
  return async (req: NextRequest): Promise<NextResponse> => {
    try {
      if (limited(req)) return failJson("Too many requests — slow down for a moment.", 429);
      const parsed = schema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
      if (!parsed.success) return failJson("That request looks incomplete. Check the link or text and try again.", 400);
      return await fn(parsed.data, req);
    } catch (e) {
      return failJson(`Something went wrong on our side${e instanceof Error && process.env.NODE_ENV !== "production" ? `: ${e.message}` : ""}. Please retry.`, 500);
    }
  };
}

export { z };
