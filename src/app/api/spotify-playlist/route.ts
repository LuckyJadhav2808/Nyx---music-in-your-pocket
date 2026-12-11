import { failJson, LRU, okJson, parseAllowedUrl, route, withTimeout, z } from "@/server/http";
import type { Track } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
type Parsed = { kind: string; title: string; subtitle?: string; cover?: string; tracks: Track[] };
const cache = new LRU<Parsed>(60, 15 * 60_000);

function parseRef(u: URL): { kind: "playlist" | "album" | "track"; id: string } | null {
  const m = u.pathname.match(/\/(playlist|album|track)\/([A-Za-z0-9]{10,30})/);
  return m ? { kind: m[1] as "playlist" | "album" | "track", id: m[2] } : null;
}

async function fetchEmbed(kind: string, id: string): Promise<Parsed | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`https://open.spotify.com/embed/${kind}/${id}`, { headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.9" }, signal: ctrl.signal });
    if (!res.ok) return null;
    const html = await res.text();
    const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) return null;
    const json = JSON.parse(m[1]);
    const e = json?.props?.pageProps?.state?.data?.entity;
    if (!e) return null;
    const cover: string | undefined = e.coverArt?.sources?.[0]?.url ?? e.visualIdentity?.image?.[0]?.url;
    const title: string = e.name ?? e.title ?? "Spotify import";
     
    const toTrack = (x: any, i: number): Track | null => {
      const uri: string = x.uri ?? "";
      const sid = uri.split(":").pop() || `${id}-${i}`;
      const name: string = x.title ?? x.name;
      if (!name) return null;
      const artist: string = x.subtitle ?? x.artists?.map((a: { name: string }) => a.name).join(", ") ?? e.subtitle ?? "Unknown artist";
      return {
        id: `sp:${sid}`,
        spotifyId: sid,
        title: name,
        artist: artist.replace(/\u00a0/g, " "),
        duration: x.duration ? Math.round(x.duration / 1000) : undefined,
        album: kind === "album" ? title : undefined,
        art: kind === "album" ? cover : undefined,
        source: "spotify",
      };
    };
    const raw = Array.isArray(e.trackList) ? e.trackList : kind === "track" ? [e] : [];
    const tracks = raw.map(toTrack).filter(Boolean) as Track[];
    if (!tracks.length) return null;
    return { kind, title, subtitle: e.subtitle, cover, tracks };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function oembed(url: string) {
  return withTimeout(
    fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`, { headers: { "user-agent": UA } }).then((r) => (r.ok ? r.json() : null)),
    3000,
    null,
  );
}

const schema = z.object({ url: z.string().min(5).max(600), offset: z.coerce.number().int().min(0).max(5000).default(0) });

export const GET = route(schema, async ({ url, offset }) => {
  const u = parseAllowedUrl(url);
  const ref = u && /spotify\.com$/.test(u.hostname) ? parseRef(u) : null;
  if (!u || !ref) return failJson("That doesn't look like a Spotify playlist, album or track link.", 400, { code: "bad_url" });
  const key = `${ref.kind}:${ref.id}`;
  let parsed = cache.get(key) ?? null;
  if (!parsed) {
    parsed = await fetchEmbed(ref.kind, ref.id);
    if (!parsed) parsed = await fetchEmbed(ref.kind, ref.id); // one quick retry
    if (parsed) cache.set(key, parsed);
  }
  if (!parsed) {
    const meta = await oembed(`https://open.spotify.com/${ref.kind}/${ref.id}`);
    return failJson(
      "Spotify wouldn't share this playlist right now. You can paste your song list instead, or import a YouTube playlist.",
      502,
      { code: "spotify_unavailable", meta: meta ? { title: meta.title, thumbnail: meta.thumbnail_url } : null },
    );
  }
  const page = parsed.tracks.slice(offset, offset + 100);
  const next = offset + 100 < parsed.tracks.length ? offset + 100 : null;
  return okJson(
    { kind: parsed.kind, title: parsed.title, subtitle: parsed.subtitle, cover: parsed.cover, total: parsed.tracks.length, tracks: page, nextOffset: next, note: parsed.tracks.length >= 100 ? "Spotify shares up to 100 songs per playlist link." : undefined },
    "public, s-maxage=300, stale-while-revalidate=1800",
  );
});
