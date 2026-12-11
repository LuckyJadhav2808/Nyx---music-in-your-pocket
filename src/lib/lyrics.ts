import type { Track } from "./types";

export interface LyricLine {
  t: number;
  text: string;
}
export interface Lyrics {
  synced: LyricLine[] | null;
  plain: string | null;
}

const cache = new Map<string, Lyrics | null>();

function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const line of lrc.split("\n")) {
    const m = line.match(/^\s*((?:\[\d+:\d+(?:\.\d+)?\])+)\s*(.*)$/);
    if (!m) continue;
    for (const ts of m[1].match(/\[(\d+):(\d+(?:\.\d+)?)\]/g) ?? []) {
      const p = ts.match(/\[(\d+):(\d+(?:\.\d+)?)\]/)!;
      out.push({ t: Number(p[1]) * 60 + Number(p[2]), text: m[2] });
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

const clean = (s: string) => s.replace(/\s*[(\[].*?[)\]]/g, "").replace(/\s+/g, " ").trim();

type Rec = { syncedLyrics?: string | null; plainLyrics?: string | null; instrumental?: boolean };
function shape(r: Rec | null | undefined): Lyrics | null {
  if (!r || r.instrumental) return null;
  const synced = r.syncedLyrics ? parseLrc(r.syncedLyrics) : null;
  if (synced?.length) return { synced, plain: r.plainLyrics ?? null };
  return r.plainLyrics ? { synced: null, plain: r.plainLyrics } : null;
}

export async function fetchLyrics(t: Track, signal?: AbortSignal): Promise<Lyrics | null> {
  if (cache.has(t.id)) return cache.get(t.id) ?? null;
  const title = clean(t.title);
  const artist = clean(t.artist.split(/,|&/)[0]);
  let res: Lyrics | null = null;
  try {
    const qs = new URLSearchParams({ artist_name: artist, track_name: title });
    if (t.duration) qs.set("duration", String(t.duration));
    const r = await fetch(`https://lrclib.net/api/get?${qs}`, { signal });
    if (r.ok) res = shape(await r.json());
    if (!res) {
      const s = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(`${artist} ${title}`)}`, { signal });
      if (s.ok) {
        const arr = (await s.json()) as Rec[];
        res = shape(arr.find((x) => x.syncedLyrics) ?? arr[0]);
      }
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
  }
  cache.set(t.id, res);
  return res;
}
