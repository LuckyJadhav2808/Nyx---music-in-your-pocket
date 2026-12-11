"use client";
import { useMemo, useState } from "react";
import { useLibrary } from "@/store/library";
import type { AffinityRow, Mix, Playlist, Track } from "./types";

const DAY = 864e5;

/** Decayed affinity: plays + completions + likes − skips, halving roughly every 3 weeks. */
export function affinityScore(a: AffinityRow | undefined, now = Date.now()) {
  if (!a) return 0;
  const raw = a.plays + 1.5 * a.completed + 3 * a.likes - 2 * a.skips;
  return raw * Math.exp(-(now - a.lastAt) / (30 * DAY));
}

export const BUCKETS = [
  { key: "morning", name: "Morning", from: 5, to: 11, blurb: "for slow starts" },
  { key: "focus", name: "Focus", from: 11, to: 17, blurb: "for getting things done" },
  { key: "energy", name: "Energy", from: 17, to: 22, blurb: "for the golden hours" },
  { key: "late", name: "Late night", from: 22, to: 29, blurb: "for after dark" },
] as const;

export function bucketOf(hour: number) {
  const h = hour < 5 ? hour + 24 : hour;
  return BUCKETS.find((b) => h >= b.from && h < b.to) ?? BUCKETS[3];
}

export interface HomeData {
  hasHistory: boolean;
  last?: Track;
  continueTracks: Track[];
  recentPlaylists: Playlist[];
  timeMixes: Mix[];
  rediscover: Track[];
  weekly: Track[];
  artistRails: { artist: string; tracks: Track[] }[];
  seeds: Track[];
  potd?: { id: string; name: string; tracks: Track[]; href: string };
}

export function useHomeData(): HomeData {
  const tracks = useLibrary((s) => s.tracks);
  const history = useLibrary((s) => s.history);
  const likes = useLibrary((s) => s.likes);
  const playlists = useLibrary((s) => s.playlists);
  const plTracks = useLibrary((s) => s.plTracks);
  const affinity = useLibrary((s) => s.affinity);

  const [now] = useState(() => Date.now());

  return useMemo(() => {
    const uniq = <T,>(a: T[], key: (t: T) => string) => {
      const s = new Set<string>();
      return a.filter((x) => (s.has(key(x)) ? false : (s.add(key(x)), true)));
    };
    const played = history.map((h) => tracks[h.trackId]).filter(Boolean);
    const continueTracks = uniq(played, (t) => t.id).slice(0, 14);

    // time-of-day mixes from your own history
    const counts: Record<string, Map<string, number>> = {};
    for (const h of history) {
      const b = bucketOf(h.hour).key;
      (counts[b] ??= new Map()).set(h.trackId, (counts[b].get(h.trackId) ?? 0) + 1);
    }
    const current = bucketOf(new Date().getHours()).key;
    const timeMixes: Mix[] = BUCKETS.map((b) => {
      const list = [...(counts[b.key]?.entries() ?? [])].sort((x, y) => y[1] - x[1]).map(([id]) => tracks[id]).filter(Boolean).slice(0, 30);
      return { id: `mix-${b.key}`, title: `${b.name} mix`, subtitle: `Your songs ${b.blurb}`, eyebrow: b.key === current ? "ON NOW" : "YOUR MIX", tracks: list };
    })
      .filter((m) => m.tracks.length >= 3)
      .sort((a, b) => (a.eyebrow === "ON NOW" ? -1 : b.eyebrow === "ON NOW" ? 1 : 0));

    // rediscover: liked but untouched for 30+ days
    const lastPlay = new Map<string, number>();
    for (const h of history) if (!lastPlay.has(h.trackId)) lastPlay.set(h.trackId, h.at);
    const rediscover = Object.keys(likes)
      .filter((id) => tracks[id] && (lastPlay.get(id) ?? 0) < now - 30 * DAY)
      .map((id) => tracks[id])
      .slice(0, 20);

    const since = now - 7 * DAY;
    const wk = new Map<string, number>();
    for (const h of history) if (h.at >= since) wk.set(h.trackId, (wk.get(h.trackId) ?? 0) + 1);
    const weekly = [...wk.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => tracks[id]).filter(Boolean).slice(0, 20);

    // artists by decayed affinity
    const artistScores = Object.values(affinity)
      .filter((a) => a.key.startsWith("artist:"))
      .map((a) => ({ artist: a.key.slice(7), score: affinityScore(a, now) }))
      .filter((a) => a.score > 1)
      .sort((a, b) => b.score - a.score);
    const artistRails = artistScores
      .slice(0, 3)
      .map((a) => ({ artist: a.artist, tracks: Object.values(tracks).filter((t) => t.artist === a.artist).slice(0, 20) }))
      .filter((r) => r.tracks.length >= 3);

    // seeds for "because you played": best-scoring recent distinct artists with a videoId
    const seeds = uniq(
      continueTracks.filter((t) => t.videoId && affinityScore(affinity[`track:${t.id}`], now) >= 0),
      (t) => t.artist,
    ).slice(0, 2);

    const recentPlaylists = playlists.filter((p) => p.source !== "manual" || (plTracks[p.id]?.length ?? 0) > 0).slice(0, 10);
    const day = Math.floor(now / DAY);
    const pool = playlists.filter((p) => (plTracks[p.id]?.length ?? 0) >= 3);
    const pick = pool.length ? pool[day % pool.length] : undefined;
    const potd = pick
      ? { id: pick.id, name: pick.name, tracks: (plTracks[pick.id] ?? []).map((i) => tracks[i]).filter(Boolean), href: `/playlist/${pick.id}` }
      : undefined;

    return { hasHistory: history.length > 0, last: continueTracks[0], continueTracks, recentPlaylists, timeMixes, rediscover, weekly, artistRails, seeds, potd };
  }, [tracks, history, likes, playlists, plTracks, affinity, now]);
}
