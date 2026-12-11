import { Innertube, Log } from "youtubei.js";
import type { Track } from "@/lib/types";

let p: Promise<Innertube> | null = null;
export function getYT(): Promise<Innertube> {
  Log.setLevel(Log.Level.NONE);
  p ??= Innertube.create({ retrieve_player: false, generate_session_locally: true }).catch((e) => {
    p = null;
    throw e;
  });
  return p;
}

export const cleanArtist = (n: string) =>
  n
    .replace(/\s*-\s*Topic$/i, "")
    .replace(/VEVO$/i, "")
    .replace(/\s*Official$/i, "")
    .trim();

const NOISE = /\s*[(\[](official\s*(music\s*)?(video|audio|lyric\s*video|visualizer)|lyrics?|audio|hd|hq|4k|music video|visualizer)[^)\]]*[)\]]/gi;

export function parseTitle(rawTitle: string, channel: string): { title: string; artist: string } {
  const cleaned = rawTitle.replace(NOISE, "").replace(/\s{2,}/g, " ").trim();
  const isTopic = /-\s*topic$/i.test(channel);
  if (!isTopic) {
    const m = cleaned.split(/\s[-–—]\s/);
    if (m.length >= 2 && m[0].length < 60) return { artist: m[0].trim(), title: m.slice(1).join(" - ").trim() };
  }
  return { title: cleaned || rawTitle, artist: cleanArtist(channel) || "Unknown artist" };
}

export function ytTrack(id: string, rawTitle: string, channel: string, durationSec: number | undefined, source: Track["source"] = "youtube"): Track {
  const { title, artist } = parseTitle(rawTitle, channel);
  return { id: `yt:${id}`, videoId: id, title, artist, duration: durationSec && durationSec > 0 ? Math.round(durationSec) : undefined, source };
}

export function parseClock(s: string | undefined): number | undefined {
  if (!s) return undefined;
  const parts = s.trim().split(":").map(Number);
  if (parts.some((n) => Number.isNaN(n))) return undefined;
  return parts.reduce((a, n) => a * 60 + n, 0);
}
