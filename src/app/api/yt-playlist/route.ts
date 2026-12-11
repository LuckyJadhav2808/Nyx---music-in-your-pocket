import { failJson, LRU, okJson, parseAllowedUrl, route, withTimeout, z } from "@/server/http";
import { getYT, parseClock, ytTrack } from "@/server/yt";
import type { Track } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const PAGE = 100;
type Entry = {
   
  feed: any;
  items: Track[];
  title: string;
  total?: number;
  cover?: string;
  author?: string;
};
const cache = new LRU<Entry>(30, 15 * 60_000);

 
function parseItems(items: any[]): Track[] {
  const out: Track[] = [];
  for (const it of items ?? []) {
    const id: string | undefined = it?.id ?? it?.content_id;
    const title: string | undefined = it?.title?.text ?? it?.metadata?.title?.text;
    if (!id || !title || id.length !== 11) continue;
    if (it?.content_type && it.content_type !== "VIDEO") continue;
    if (/^(private|deleted) video$/i.test(title.trim())) continue;
    if (it.is_playable === false) continue;
    const channel: string = it?.author?.name ?? it?.metadata?.metadata?.metadata_rows?.[0]?.metadata_parts?.[0]?.text?.text ?? "";
    const dur: number | undefined = it?.duration?.seconds ?? parseClock(it?.content_image?.overlays?.[0]?.badges?.[0]?.text);
    out.push(ytTrack(id, title, channel, dur));
  }
  return out;
}

const schema = z.object({ url: z.string().min(5).max(600), cursor: z.coerce.number().int().min(0).max(5000).default(0) });

export const GET = route(schema, async ({ url, cursor }) => {
  const u = parseAllowedUrl(url);
  if (!u) return failJson("That doesn't look like a YouTube or Spotify link.", 400, { code: "bad_url" });
  const yt = await getYT();
  const list = u.searchParams.get("list");
  const vid = u.hostname === "youtu.be" ? u.pathname.slice(1, 12) : u.searchParams.get("v");

  if (!list) {
    if (!vid) return failJson("That link doesn't include a playlist. Paste a playlist link, or use Search for single songs.", 400, { code: "no_list" });
    const info = await withTimeout(yt.getBasicInfo(vid), 8000, null);
    if (!info?.basic_info?.title) return failJson("We couldn't read that video. It may be private or unavailable.", 404, { code: "not_found" });
    const b = info.basic_info;
    const t = ytTrack(vid, b.title ?? "", b.author ?? "", b.duration);
    return okJson({ title: t.title, author: t.artist, cover: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`, total: 1, tracks: [t], nextCursor: null }, "public, s-maxage=600");
  }

  let entry = cache.get(list);
  if (!entry) {
     
    const feed: any = await withTimeout(yt.getPlaylist(list).catch(() => null), 9000, null);
    if (!feed?.info?.title && !feed?.items?.length) {
      return failJson("We couldn't open that playlist. It might be private, or a personalised mix YouTube doesn't share. Try a public playlist.", 404, { code: "not_found" });
    }
    const totalNum = parseInt(String(feed.info?.total_items ?? "").replace(/[^0-9]/g, ""), 10);
    entry = {
      feed,
      items: parseItems(feed.items),
      title: feed.info?.title ?? "YouTube playlist",
      total: Number.isFinite(totalNum) ? totalNum : undefined,
      cover: feed.info?.thumbnails?.[0]?.url ?? (feed.items?.[0]?.id ? `https://i.ytimg.com/vi/${feed.items[0].id}/hqdefault.jpg` : undefined),
      author: feed.info?.author?.name,
    };
    cache.set(list, entry);
  }
  const want = cursor + PAGE;
  const deadline = Date.now() + 8000;
  while (entry.items.length < want && entry.feed?.has_continuation && Date.now() < deadline) {
    try {
      entry.feed = await entry.feed.getContinuation();
      entry.items.push(...parseItems(entry.feed.items));
    } catch {
      break;
    }
  }
  const slice = entry.items.slice(cursor, want);
  const more = entry.items.length > want || !!entry.feed?.has_continuation;
  return okJson(
    {
      title: entry.title,
      author: entry.author,
      cover: entry.cover,
      total: entry.total ?? entry.items.length,
      tracks: slice,
      nextCursor: more && slice.length ? want : null,
      partial: Date.now() >= deadline,
    },
    "public, s-maxage=120, stale-while-revalidate=600",
  );
});
