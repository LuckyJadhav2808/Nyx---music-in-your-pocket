import { YouTube } from "youtube-sr";
import { LRU, okJson, route, withTimeout, z } from "@/server/http";
import { getYT, parseClock, ytTrack } from "@/server/yt";
import type { Track } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

const cache = new LRU<Track[]>(500, 30 * 60_000);
const schema = z.object({
  videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  title: z.string().max(200).optional(),
});

 
function parseFeed(feed: any[], seed: string): Track[] {
  const out: Track[] = [];
  for (const it of feed ?? []) {
    const id: string | undefined = it?.content_id ?? it?.id ?? it?.video_id;
    if (!id || id.length !== 11 || id === seed) continue;
    const title: string | undefined = it?.metadata?.title?.text ?? it?.title?.text;
    if (!title) continue;
    const channel: string =
      it?.author?.name ?? it?.metadata?.metadata?.metadata_rows?.[0]?.metadata_parts?.[0]?.text?.text ?? "";
    const badge: string | undefined = it?.content_image?.overlays?.[0]?.badges?.[0]?.text ?? it?.duration?.text;
    const dur = it?.duration?.seconds ?? parseClock(badge);
    if (dur !== undefined && (dur < 60 || dur > 12 * 60)) continue;
    if (dur === undefined && !badge) continue;
    out.push(ytTrack(id, title, channel, dur, "youtube"));
  }
  return out;
}

export const GET = route(schema, async ({ videoId, title }) => {
  const hit = cache.get(videoId);
  if (hit) return okJson({ tracks: hit }, "public, s-maxage=1800, stale-while-revalidate=7200");
  let tracks: Track[] = [];
  try {
    const yt = await getYT();
    const info = await withTimeout(yt.getInfo(videoId), 8000, null);
     
    tracks = parseFeed(((info as any)?.watch_next_feed as any[]) ?? [], videoId);
  } catch {
    tracks = [];
  }
  if (tracks.length < 4 && title) {
    const res = await withTimeout(YouTube.search(`${title} similar songs`, { limit: 15, type: "video" }).catch(() => []), 6000, []);
    const extra = res
      .filter((v) => v.id && v.id !== videoId && (v.duration ?? 0) > 60_000 && (v.duration ?? 0) < 12 * 60_000)
      .map((v) => ytTrack(v.id as string, v.title ?? "", v.channel?.name ?? "", (v.duration ?? 0) / 1000));
    tracks = [...tracks, ...extra];
  }
  const seen = new Set<string>();
  tracks = tracks.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true))).slice(0, 25);
  if (tracks.length) cache.set(videoId, tracks);
  return okJson({ tracks }, tracks.length ? "public, s-maxage=1800, stale-while-revalidate=7200" : "no-store");
});
