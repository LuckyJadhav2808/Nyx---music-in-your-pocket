import { YouTube } from "youtube-sr";
import { LRU, okJson, route, withTimeout, z } from "@/server/http";
import { cleanArtist, ytTrack } from "@/server/yt";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

const cache = new LRU<Record<string, unknown>>(500, 10 * 60_000);
const schema = z.object({ q: z.string().min(1).max(120), mode: z.enum(["full", "suggest"]).default("full") });

async function suggest(q: string): Promise<string[]> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 2500);
  try {
    const r = await fetch(`https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
    const j = (await r.json()) as [string, string[]];
    return (j[1] ?? []).slice(0, 7);
  } catch {
    return [];
  } finally {
    clearTimeout(t);
  }
}

export const GET = route(schema, async ({ q, mode }) => {
  if (mode === "suggest") return okJson({ suggestions: await suggest(q) }, "public, s-maxage=600, stale-while-revalidate=3600");
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit) return okJson(hit, "public, s-maxage=300, stale-while-revalidate=1800");

  const [videos, channels, lists, suggestions] = await Promise.all([
    withTimeout(YouTube.search(q, { limit: 24, type: "video", safeSearch: false }).catch(() => []), 8000, []),
    withTimeout(YouTube.search(q, { limit: 5, type: "channel", safeSearch: false }).catch(() => []), 6000, []),
    withTimeout(YouTube.search(q, { limit: 6, type: "playlist", safeSearch: false }).catch(() => []), 6000, []),
    suggest(q),
  ]);
  const isSong = (v: { id?: string; duration?: number }) => !!v.id && (v.duration ?? 0) > 30_000 && (v.duration ?? 0) < 12 * 60_000;
  let pool = videos.filter(isSong);
  if (pool.length < 6) {
    // generic queries ("top hits", "chill lofi") mostly return hour-long mixes; look for single songs instead
    const extra = await withTimeout(YouTube.search(`${q} official audio songs`, { limit: 24, type: "video", safeSearch: false }).catch(() => []), 6000, []);
    const seenIds = new Set(pool.map((v) => v.id));
    pool = [...pool, ...extra.filter((v) => isSong(v) && !seenIds.has(v.id))];
  }
  const songs = pool.map((v) => ytTrack(v.id as string, v.title ?? "", v.channel?.name ?? "", (v.duration ?? 0) / 1000, "search"));
  const artists = channels.map((c) => ({ id: c.id, name: cleanArtist(c.name ?? ""), image: c.icon?.url, subscribers: c.subscribers })).filter((c) => c.id && c.name);
  const playlists = lists
    .filter((p) => p.id)
    .map((p) => ({ id: p.id as string, title: p.title ?? "Playlist", thumb: p.thumbnail?.url, count: p.videoCount, channel: p.channel?.name }));
  const data = { songs, artists, playlists, suggestions };
  if (songs.length) cache.set(key, data);
  return okJson(data, songs.length ? "public, s-maxage=300, stale-while-revalidate=1800" : "no-store");
});
