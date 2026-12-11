"use client";
import { create } from "zustand";
import { toast } from "sonner";
import { getDB, idbAvailable, kvGet, kvSet, safe } from "@/lib/idb";
import { normKey, uid } from "@/lib/util";
import type { AffinityRow, Candidate, HistoryRow, MatchRow, Playlist, Track } from "@/lib/types";

export interface PlaylistSnapshot {
  playlist: Playlist;
  trackIds: string[];
}

interface LibraryState {
  ready: boolean;
  memoryOnly: boolean;
  tracks: Record<string, Track>;
  playlists: Playlist[];
  plTracks: Record<string, string[]>;
  likes: Record<string, number>;
  history: HistoryRow[];
  searches: string[];
  affinity: Record<string, AffinityRow>;
  matches: Record<string, MatchRow>;
  init: () => Promise<void>;
  upsertTracks: (t: Track[]) => void;
  createPlaylist: (name: string, tracks?: Track[], meta?: Partial<Playlist>) => string;
  addToPlaylist: (id: string, tracks: Track[]) => number;
  removeFromPlaylist: (id: string, trackIds: string[]) => void;
  reorderPlaylist: (id: string, ids: string[]) => void;
  movePlaylistTrack: (id: string, from: number, to: number) => void;
  renamePlaylist: (id: string, name: string) => void;
  deletePlaylist: (id: string) => PlaylistSnapshot | null;
  restorePlaylist: (s: PlaylistSnapshot) => void;
  duplicatePlaylist: (id: string) => string | null;
  togglePin: (id: string) => void;
  toggleLike: (t: Track) => boolean;
  recordPlay: (t: Track) => void;
  recordSkip: (t: Track) => void;
  recordComplete: (t: Track) => void;
  setMatch: (track: Track, candidates: Candidate[], videoId: string, manual?: boolean) => void;
  getMatch: (title: string, artist: string) => MatchRow | undefined;
  addSearch: (q: string) => void;
  clearSearches: () => void;
  exportBackup: () => Promise<Record<string, unknown>>;
  importBackup: (data: Record<string, unknown>) => Promise<number>;
  clearCache: () => Promise<void>;
  resetAll: () => Promise<void>;
}

const persistPL = (id: string, ids: string[]) =>
  safe(async (db) => {
    await db.transaction("rw", db.playlistTracks, async () => {
      await db.playlistTracks.where("playlistId").equals(id).delete();
      await db.playlistTracks.bulkAdd(ids.map((trackId, position) => ({ playlistId: id, trackId, position })));
    });
  }, undefined);

const putPlaylist = (p: Playlist) => safe(async (db) => void (await db.playlists.put(p)), undefined);
const putTracks = (t: Track[]) => safe(async (db) => void (await db.tracks.bulkPut(t)), undefined);

function bump(get: () => LibraryState, set: (p: Partial<LibraryState>) => void, key: string, field: "plays" | "completed" | "skips" | "likes", delta = 1) {
  const cur = get().affinity[key] ?? { key, plays: 0, completed: 0, skips: 0, likes: 0, lastAt: 0 };
  const next = { ...cur, [field]: Math.max(0, cur[field] + delta), lastAt: Date.now() };
  set({ affinity: { ...get().affinity, [key]: next } });
  void safe(async (db) => void (await db.affinity.put(next)), undefined);
}

export const useLibrary = create<LibraryState>((set, get) => ({
  ready: false,
  memoryOnly: false,
  tracks: {},
  playlists: [],
  plTracks: {},
  likes: {},
  history: [],
  searches: [],
  affinity: {},
  matches: {},

  init: async () => {
    if (get().ready) return;
    const db = getDB();
    if (!db) {
      set({ ready: true, memoryOnly: true });
      toast("Storage is unavailable in this browser. Nyx will work, but changes won't be saved.", { id: "mem" });
      return;
    }
    try {
      const [tracks, playlists, rows, likes, history, searches, aff, matches] = await Promise.all([
        db.tracks.toArray(),
        db.playlists.toArray(),
        db.playlistTracks.toArray(),
        db.likes.toArray(),
        db.history.orderBy("at").reverse().limit(2500).toArray(),
        db.searchHistory.orderBy("at").reverse().limit(12).toArray(),
        db.affinity.toArray(),
        db.matchCache.toArray(),
      ]);
      const tm: Record<string, Track> = {};
      tracks.forEach((t) => (tm[t.id] = t));
      const plt: Record<string, string[]> = {};
      rows.sort((a, b) => a.position - b.position).forEach((r) => (plt[r.playlistId] ??= []).push(r.trackId));
      const lk: Record<string, number> = {};
      likes.forEach((l) => (lk[l.trackId] = l.at));
      const am: Record<string, AffinityRow> = {};
      aff.forEach((a) => (am[a.key] = a));
      const mm: Record<string, MatchRow> = {};
      matches.forEach((m) => (mm[m.key] = m));
      set({
        ready: true,
        tracks: tm,
        playlists: playlists.sort((a, b) => b.updatedAt - a.updatedAt),
        plTracks: plt,
        likes: lk,
        history,
        searches: searches.map((s) => s.q),
        affinity: am,
        matches: mm,
      });
      void navigator.storage?.persist?.();
    } catch {
      set({ ready: true, memoryOnly: true });
      toast("Couldn't open local storage. Nyx will work, but changes may not be saved.", { id: "mem" });
    }
  },

  upsertTracks: (list) => {
    if (!list.length) return;
    const tracks = { ...get().tracks };
    const out: Track[] = [];
    for (const t of list) {
      const old = tracks[t.id];
      const merged: Track = old
        ? { ...old, ...t, videoId: t.videoId ?? old.videoId, candidates: t.candidates ?? old.candidates, art: t.art ?? old.art }
        : t;
      tracks[t.id] = merged;
      out.push(merged);
    }
    set({ tracks });
    void putTracks(out);
  },

  createPlaylist: (name, tracks = [], meta = {}) => {
    const id = meta.id ?? uid();
    const now = Date.now();
    const playlist: Playlist = { kind: "playlist", source: "manual", ...meta, id, name: name.trim() || "Untitled playlist", createdAt: now, updatedAt: now };
    get().upsertTracks(tracks);
    const ids = Array.from(new Set(tracks.map((t) => t.id)));
    set({ playlists: [playlist, ...get().playlists], plTracks: { ...get().plTracks, [id]: ids } });
    void putPlaylist(playlist);
    void persistPL(id, ids);
    return id;
  },

  addToPlaylist: (id, tracks) => {
    const cur = get().plTracks[id] ?? [];
    const have = new Set(cur);
    const fresh = tracks.filter((t, i) => !have.has(t.id) && tracks.findIndex((x) => x.id === t.id) === i);
    if (!fresh.length) return 0;
    get().upsertTracks(fresh);
    const ids = [...cur, ...fresh.map((t) => t.id)];
    const pl = get().playlists.find((p) => p.id === id);
    const upd = pl ? { ...pl, updatedAt: Date.now() } : undefined;
    set({
      plTracks: { ...get().plTracks, [id]: ids },
      playlists: upd ? get().playlists.map((p) => (p.id === id ? upd : p)) : get().playlists,
    });
    if (upd) void putPlaylist(upd);
    void persistPL(id, ids);
    return fresh.length;
  },

  removeFromPlaylist: (id, trackIds) => {
    const rm = new Set(trackIds);
    const ids = (get().plTracks[id] ?? []).filter((t) => !rm.has(t));
    set({ plTracks: { ...get().plTracks, [id]: ids } });
    void persistPL(id, ids);
  },

  reorderPlaylist: (id, ids) => {
    set({ plTracks: { ...get().plTracks, [id]: ids } });
    void persistPL(id, ids);
  },

  movePlaylistTrack: (id, from, to) => {
    const ids = (get().plTracks[id] ?? []).slice();
    if (to < 0 || to >= ids.length || from === to) return;
    const [m] = ids.splice(from, 1);
    ids.splice(to, 0, m);
    get().reorderPlaylist(id, ids);
  },

  renamePlaylist: (id, name) => {
    const playlists = get().playlists.map((p) => (p.id === id ? { ...p, name: name.trim() || p.name, updatedAt: Date.now() } : p));
    set({ playlists });
    const p = playlists.find((x) => x.id === id);
    if (p) void putPlaylist(p);
  },

  deletePlaylist: (id) => {
    const playlist = get().playlists.find((p) => p.id === id);
    if (!playlist) return null;
    const trackIds = get().plTracks[id] ?? [];
    const plTracks = { ...get().plTracks };
    delete plTracks[id];
    set({ playlists: get().playlists.filter((p) => p.id !== id), plTracks });
    void safe(async (db) => {
      await db.playlists.delete(id);
      await db.playlistTracks.where("playlistId").equals(id).delete();
    }, undefined);
    return { playlist, trackIds };
  },

  restorePlaylist: ({ playlist, trackIds }) => {
    set({ playlists: [playlist, ...get().playlists], plTracks: { ...get().plTracks, [playlist.id]: trackIds } });
    void putPlaylist(playlist);
    void persistPL(playlist.id, trackIds);
  },

  duplicatePlaylist: (id) => {
    const p = get().playlists.find((x) => x.id === id);
    if (!p) return null;
    const tracks = (get().plTracks[id] ?? []).map((t) => get().tracks[t]).filter(Boolean);
    return get().createPlaylist(`${p.name} (copy)`, tracks, { art: p.art, description: p.description });
  },

  togglePin: (id) => {
    const playlists = get().playlists.map((p) => (p.id === id ? { ...p, pinned: !p.pinned } : p));
    set({ playlists });
    const p = playlists.find((x) => x.id === id);
    if (p) void putPlaylist(p);
  },

  toggleLike: (t) => {
    const likes = { ...get().likes };
    const liked = !!likes[t.id];
    if (liked) {
      delete likes[t.id];
      void safe(async (db) => void (await db.likes.delete(t.id)), undefined);
    } else {
      likes[t.id] = Date.now();
      get().upsertTracks([t]);
      void safe(async (db) => void (await db.likes.put({ trackId: t.id, at: likes[t.id] })), undefined);
    }
    set({ likes });
    bump(get, set, `artist:${t.artist}`, "likes", liked ? -1 : 1);
    return !liked;
  },

  recordPlay: (t) => {
    const at = Date.now();
    const row: HistoryRow = { trackId: t.id, artist: t.artist, at, hour: new Date(at).getHours() };
    get().upsertTracks([t]);
    set({ history: [row, ...get().history].slice(0, 2500) });
    void safe(async (db) => void (await db.history.add(row)), undefined);
    bump(get, set, `artist:${t.artist}`, "plays");
    bump(get, set, `track:${t.id}`, "plays");
  },
  recordSkip: (t) => {
    bump(get, set, `artist:${t.artist}`, "skips");
    bump(get, set, `track:${t.id}`, "skips");
  },
  recordComplete: (t) => {
    bump(get, set, `artist:${t.artist}`, "completed");
    bump(get, set, `track:${t.id}`, "completed");
  },

  setMatch: (track, candidates, videoId, manual) => {
    const key = normKey(track.title, track.artist);
    const row: MatchRow = { key, videoId, candidates, manual, at: Date.now() };
    const prev = get().matches[key];
    if (prev?.manual && !manual) return;
    const updated: Track = { ...(get().tracks[track.id] ?? track), videoId, candidates };
    set({ matches: { ...get().matches, [key]: row }, tracks: { ...get().tracks, [track.id]: updated } });
    void safe(async (db) => void (await db.matchCache.put(row)), undefined);
    void putTracks([updated]);
  },
  getMatch: (title, artist) => get().matches[normKey(title, artist)],

  addSearch: (q) => {
    const s = q.trim();
    if (!s) return;
    set({ searches: [s, ...get().searches.filter((x) => x !== s)].slice(0, 12) });
    void safe(async (db) => void (await db.searchHistory.put({ q: s, at: Date.now() })), undefined);
  },
  clearSearches: () => {
    set({ searches: [] });
    void safe(async (db) => void (await db.searchHistory.clear()), undefined);
  },

  exportBackup: async () => {
    const s = get();
    const prefs = (await kvGet("prefs")) ?? null;
    return {
      app: "nyx",
      version: 1,
      exportedAt: Date.now(),
      tracks: Object.values(s.tracks),
      playlists: s.playlists,
      playlistTracks: s.plTracks,
      likes: s.likes,
      history: s.history.slice(0, 1000),
      matchCache: Object.values(s.matches).filter((m) => m.manual),
      prefs,
    };
  },

  importBackup: async (data) => {
    if (data.app !== "nyx" || !Array.isArray(data.playlists)) throw new Error("That file isn't a Nyx backup.");
    const s = get();
    get().upsertTracks((data.tracks as Track[]) ?? []);
    let added = 0;
    const known = new Set(s.playlists.map((p) => p.id));
    const pt = (data.playlistTracks ?? {}) as Record<string, string[]>;
    for (const p of data.playlists as Playlist[]) {
      if (known.has(p.id)) continue;
      set({ playlists: [p, ...get().playlists], plTracks: { ...get().plTracks, [p.id]: pt[p.id] ?? [] } });
      void putPlaylist(p);
      void persistPL(p.id, pt[p.id] ?? []);
      added++;
    }
    const likes = { ...get().likes, ...((data.likes as Record<string, number>) ?? {}) };
    set({ likes });
    void safe(async (db) => void (await db.likes.bulkPut(Object.entries(likes).map(([trackId, at]) => ({ trackId, at })))), undefined);
    for (const m of (data.matchCache as MatchRow[]) ?? []) {
      set({ matches: { ...get().matches, [m.key]: m } });
      void safe(async (db) => void (await db.matchCache.put(m)), undefined);
    }
    return added;
  },

  clearCache: async () => {
    const keep = Object.fromEntries(Object.entries(get().matches).filter(([, m]) => m.manual));
    set({ matches: keep });
    await safe(async (db) => {
      await db.palettes.clear();
      await db.matchCache.filter((m) => !m.manual).delete();
    }, undefined);
    if ("caches" in window) {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith("nyx-art")).map((n) => caches.delete(n)));
    }
  },

  resetAll: async () => {
    await safe(async (db) => {
      await Promise.all(db.tables.map((t) => t.clear()));
    }, undefined);
    try {
      localStorage.removeItem("nyx-settings");
    } catch {
      /* ignore */
    }
    set({ tracks: {}, playlists: [], plTracks: {}, likes: {}, history: [], searches: [], affinity: {}, matches: {} });
    void kvSet("noop", 0);
  },
}));

export { idbAvailable };

/** Virtual + real list resolver (liked songs, weekly top, user playlists). */
export function resolveList(
  s: Pick<LibraryState, "tracks" | "playlists" | "plTracks" | "likes" | "history">,
  id: string,
): { name: string; tracks: Track[]; playlist?: Playlist; virtual?: boolean; eyebrow: string } | null {
  if (id === "liked") {
    const tracks = Object.entries(s.likes)
      .sort((a, b) => b[1] - a[1])
      .map(([tid]) => s.tracks[tid])
      .filter(Boolean);
    return { name: "Liked songs", tracks, virtual: true, eyebrow: "YOUR FAVOURITES" };
  }
  if (id === "week") {
    const since = Date.now() - 7 * 864e5;
    const counts = new Map<string, number>();
    for (const h of s.history) if (h.at >= since) counts.set(h.trackId, (counts.get(h.trackId) ?? 0) + 1);
    const tracks = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 50)
      .map(([tid]) => s.tracks[tid])
      .filter(Boolean);
    return { name: "Most played this week", tracks, virtual: true, eyebrow: "SMART PLAYLIST" };
  }
  const playlist = s.playlists.find((p) => p.id === id);
  if (!playlist) return null;
  const tracks = (s.plTracks[id] ?? []).map((t) => s.tracks[t]).filter(Boolean);
  return { name: playlist.name, tracks, playlist, eyebrow: playlist.kind === "album" ? "ALBUM" : playlist.source === "manual" ? "YOUR PLAYLIST" : "PUBLIC PLAYLIST" };
}
