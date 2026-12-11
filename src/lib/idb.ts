import Dexie, { type Table } from "dexie";
import type { AffinityRow, HistoryRow, MatchRow, PaletteRow, Playlist, PlaylistTrackRow, Track } from "./types";

export class NyxDB extends Dexie {
  tracks!: Table<Track, string>;
  playlists!: Table<Playlist, string>;
  playlistTracks!: Table<PlaylistTrackRow, number>;
  likes!: Table<{ trackId: string; at: number }, string>;
  history!: Table<HistoryRow, number>;
  queue!: Table<Track & { pos: number }, number>;
  searchHistory!: Table<{ q: string; at: number }, string>;
  settings!: Table<{ key: string; value: unknown }, string>;
  matchCache!: Table<MatchRow, string>;
  palettes!: Table<PaletteRow, string>;
  affinity!: Table<AffinityRow, string>;

  constructor() {
    super("nyx");
    this.version(1).stores({
      tracks: "id, artist, videoId",
      playlists: "id, updatedAt, pinned",
      playlistTracks: "++id, playlistId, trackId",
      likes: "trackId, at",
      history: "++id, trackId, at, artist",
      queue: "pos",
      searchHistory: "q, at",
      settings: "key",
      matchCache: "key",
      palettes: "key",
      affinity: "key",
    });
  }
}

let instance: NyxDB | null = null;
export let idbAvailable = true;

export function getDB(): NyxDB | null {
  if (typeof window === "undefined") return null;
  if (!idbAvailable) return null;
  if (!instance) {
    try {
      if (!("indexedDB" in window) || !window.indexedDB) throw new Error("no idb");
      instance = new NyxDB();
    } catch {
      idbAvailable = false;
      return null;
    }
  }
  return instance;
}

export function markIdbBroken() {
  idbAvailable = false;
}

/** Run a DB op; silently degrade to memory-only when IndexedDB is unusable. */
export async function safe<T>(fn: (db: NyxDB) => Promise<T>, fallback: T): Promise<T> {
  const db = getDB();
  if (!db) return fallback;
  try {
    return await fn(db);
  } catch {
    return fallback;
  }
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  return safe(async (db) => (await db.settings.get(key))?.value as T | undefined, undefined);
}
export async function kvSet(key: string, value: unknown) {
  await safe(async (db) => void (await db.settings.put({ key, value })), undefined);
}
