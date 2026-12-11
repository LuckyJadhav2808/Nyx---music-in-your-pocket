import Fuse from "fuse.js";
import { YouTube } from "youtube-sr";
import { LRU, okJson, route, withTimeout, z } from "@/server/http";
import type { Candidate } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

const cache = new LRU<Candidate[]>(1500, 6 * 3600_000);
const BAD = /\b(live|cover|remix|lyric(s)?\s*video|karaoke|instrumental|reaction|8d|slowed|sped\s*up|nightcore|tutorial|lesson|mashup|bass boosted|reverb)\b/i;
const GOOD_CH = /(- topic$|vevo$|official)/i;

const schema = z.object({
  title: z.string().min(1).max(200),
  artist: z.string().max(200).default(""),
  duration: z.coerce.number().min(0).max(36000).optional(),
});

export const GET = route(schema, async ({ title, artist, duration }) => {
  const primary = artist.split(/,|&| feat\.?| ft\.?/i)[0].trim();
  const cacheKey = `${primary}|${title}|${duration ?? ""}`.toLowerCase();
  const hit = cache.get(cacheKey);
  if (hit) return okJson({ candidates: hit, cached: true }, "public, s-maxage=86400, stale-while-revalidate=604800");

  const q = `${primary} ${title}`.trim();
  const results = await withTimeout(YouTube.search(q, { limit: 14, type: "video", safeSearch: false }).catch(() => []), 8000, []);
  const wantsBad = BAD.exec(title)?.[0]?.toLowerCase();
  const docs = results.map((v) => ({
    videoId: v.id as string,
    title: v.title ?? "",
    channel: v.channel?.name ?? "",
    duration: Math.round((v.duration ?? 0) / 1000),
    thumb: v.thumbnail?.url,
  }));
  const fuse = new Fuse(docs, { keys: [{ name: "title", weight: 0.7 }, { name: "channel", weight: 0.3 }], includeScore: true, threshold: 1, ignoreLocation: true });
  const fused = new Map<string, number>();
  fuse.search(`${primary} ${title}`).forEach((r) => fused.set(r.item.videoId, 1 - (r.score ?? 1)));

  const scored = docs
    .filter((d) => d.videoId && d.duration > 30 && d.duration < 60 * 20)
    .map((d) => {
      let s = (fused.get(d.videoId) ?? 0) * 1.2;
      if (duration && duration > 0) {
        const diff = Math.abs(d.duration - duration);
        s += diff <= 5 ? 0.6 : diff <= 15 ? 0.25 : diff > 40 ? -0.5 : -0.1;
      }
      if (GOOD_CH.test(d.channel)) s += 0.4;
      if (/provided to youtube|official audio/i.test(d.title)) s += 0.2;
      if (primary && d.channel.toLowerCase().includes(primary.toLowerCase())) s += 0.15;
      const bad = BAD.exec(d.title)?.[0]?.toLowerCase();
      if (bad && bad !== wantsBad) s -= 0.6;
      return { ...d, score: Math.round(s * 1000) / 1000 };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  if (scored.length) cache.set(cacheKey, scored);
  return okJson({ candidates: scored }, scored.length ? "public, s-maxage=86400, stale-while-revalidate=604800" : "no-store");
});
