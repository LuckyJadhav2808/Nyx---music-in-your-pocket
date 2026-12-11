"use client";
import { create } from "zustand";
import { toast } from "sonner";
import { api, ApiError } from "./api";
import { useLibrary } from "@/store/library";
import { notify } from "./notify";
import { uid } from "./util";
import type { Candidate, Track } from "./types";

export interface ImportState {
  phase: "idle" | "reading" | "matching" | "done" | "paused" | "error";
  url?: string;
  title: string;
  cover?: string;
  total: number;
  matched: number;
  failed: number;
  playlistId?: string;
  error?: string;
  errorCode?: string;
  errorMeta?: { title?: string; thumbnail?: string } | null;
  note?: string;
}

const INITIAL: ImportState = { phase: "idle", title: "", total: 0, matched: 0, failed: 0 };
export const useImport = create<ImportState>(() => ({ ...INITIAL }));
const set = (p: Partial<ImportState>) => useImport.setState(p);

interface Job {
  cancelled: boolean;
  pending: Track[];
  running: number;
  pagesDone: boolean;
  id: string;
}
let job: Job | null = null;
const CONCURRENCY = 5;

function pump(j: Job) {
  while (!j.cancelled && j.running < CONCURRENCY && j.pending.length) {
    const t = j.pending.shift()!;
    j.running++;
    void matchOne(t).finally(() => {
      j.running--;
      pump(j);
      check(j);
    });
  }
  check(j);
}

function check(j: Job) {
  if (j.cancelled || job !== j) return;
  if (j.pagesDone && j.pending.length === 0 && j.running === 0) {
    const s = useImport.getState();
    if (s.phase === "matching" || s.phase === "reading") {
      set({ phase: "done" });
      toast.success(s.failed ? `Imported “${s.title}” — ${s.failed} song${s.failed > 1 ? "s" : ""} need a manual pick` : `“${s.title}” is ready`);
      void notify("Nyx import finished", `“${s.title}” is ready to play.`);
    }
  }
}

async function matchOne(t: Track) {
  const lib = useLibrary.getState();
  const cached = lib.getMatch(t.title, t.artist);
  if (cached) {
    lib.setMatch(t, cached.candidates, cached.videoId, cached.manual);
    set({ matched: useImport.getState().matched + 1 });
    return;
  }
  try {
    const r = await api<{ candidates: Candidate[] }>("/api/match", { title: t.title, artist: t.artist, duration: t.duration });
    if (r.candidates.length) {
      lib.setMatch(t, r.candidates, r.candidates[0].videoId);
      set({ matched: useImport.getState().matched + 1 });
    } else set({ failed: useImport.getState().failed + 1 });
  } catch {
    set({ failed: useImport.getState().failed + 1 });
  }
}

function enqueue(j: Job, tracks: Track[]) {
  const withVideo = tracks.filter((t) => t.videoId);
  if (withVideo.length) set({ matched: useImport.getState().matched + withVideo.length });
  j.pending.push(...tracks.filter((t) => !t.videoId));
  pump(j);
}

function newJob(): Job {
  if (job) job.cancelled = true;
  job = { cancelled: false, pending: [], running: 0, pagesDone: false, id: uid() };
  return job;
}

export function resetImport() {
  if (job) job.cancelled = true;
  set({ ...INITIAL });
}

export function cancelImport() {
  if (job) job.cancelled = true;
  const s = useImport.getState();
  if (s.phase === "reading" || s.phase === "matching") set({ phase: "paused" });
}

type Page = { tracks: Track[]; title: string; cover?: string; total?: number; nextCursor?: number | null; nextOffset?: number | null; kind?: string; subtitle?: string; author?: string; note?: string };

async function fetchPage(url: string, pos: number): Promise<Page> {
  const sp = /spotify\.com/i.test(url);
  return sp ? await api<Page>("/api/spotify-playlist", { url, offset: pos }) : await api<Page>("/api/yt-playlist", { url, cursor: pos });
}

export async function startImport(url: string): Promise<string | undefined> {
  const j = newJob();
  set({ ...INITIAL, phase: "reading", url });
  try {
    const first = await fetchPage(url, 0);
    if (j.cancelled) return;
    const sp = /spotify\.com/i.test(url);
    const isAlbum = first.kind === "album";
    const id = useLibrary.getState().createPlaylist(first.title, first.tracks, {
      art: first.cover,
      kind: isAlbum ? "album" : "playlist",
      source: sp ? "spotify" : "youtube",
      sourceUrl: url,
      artist: isAlbum ? first.subtitle : first.author,
    });
    set({ phase: "matching", title: first.title, cover: first.cover, total: first.total ?? first.tracks.length, playlistId: id, note: first.note });
    enqueue(j, first.tracks);
    let next = first.nextCursor ?? first.nextOffset ?? null;
    // background pagination
    void (async () => {
      while (next != null && !j.cancelled) {
        try {
          const page = await fetchPage(url, next);
          if (j.cancelled) return;
          useLibrary.getState().addToPlaylist(id, page.tracks);
          enqueue(j, page.tracks);
          next = page.nextCursor ?? page.nextOffset ?? null;
        } catch {
          toast("Some songs couldn't be loaded — re-sync later to fetch the rest.");
          break;
        }
      }
      j.pagesDone = true;
      check(j);
    })();
    if (next == null) {
      j.pagesDone = true;
      check(j);
    }
    return id;
  } catch (e) {
    if (j.cancelled) return;
    const err = e as ApiError;
    set({
      phase: "error",
      error: err.message || "That import didn't work.",
      errorCode: err.code,
      errorMeta: (err.data as { meta?: { title?: string; thumbnail?: string } } | undefined)?.meta ?? null,
    });
  }
}

/** Import from a plain list of tracks (pasted list / shared link). */
export function importTracks(name: string, tracks: Track[], meta: { source: "manual" | "shared"; cover?: string } = { source: "manual" }): string {
  const j = newJob();
  const id = useLibrary.getState().createPlaylist(name, tracks, { source: meta.source, art: meta.cover });
  set({ ...INITIAL, phase: "matching", title: name, total: tracks.length, playlistId: id, cover: meta.cover });
  j.pagesDone = true;
  enqueue(j, tracks);
  return id;
}

export function parsePasted(text: string): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^\s*\d+[.)]\s+/, "").trim();
    if (!line) continue;
    const m = line.split(/\s+[-–—]\s+|\t/);
    const artist = m.length > 1 ? m[0].trim() : "";
    const title = (m.length > 1 ? m.slice(1).join(" - ") : m[0]).trim();
    const key = (artist + "|" + title).toLowerCase();
    if (!title || seen.has(key)) continue;
    seen.add(key);
    out.push({ id: `m:${key.replace(/[^a-z0-9]+/g, "").slice(0, 48)}`, title, artist: artist || "Unknown artist", source: "manual" });
    if (out.length >= 500) break;
  }
  return out;
}

/** Continue matching anything in a playlist that still has no YouTube match. */
export function resumeMatching(playlistId: string) {
  const lib = useLibrary.getState();
  const tracks = (lib.plTracks[playlistId] ?? []).map((i) => lib.tracks[i]).filter((t) => t && !t.videoId);
  const pl = lib.playlists.find((p) => p.id === playlistId);
  if (!tracks.length) return toast("Everything in this playlist is already matched.");
  const j = newJob();
  set({ ...INITIAL, phase: "matching", title: pl?.name ?? "Playlist", total: tracks.length, playlistId, cover: pl?.art });
  j.pagesDone = true;
  enqueue(j, tracks);
}

/** Re-fetch an imported playlist and add only songs that are new. */
export async function resyncPlaylist(id: string) {
  const lib = useLibrary.getState();
  const pl = lib.playlists.find((p) => p.id === id);
  if (!pl?.sourceUrl) return toast("This playlist wasn't imported from a link.");
  const tid = toast.loading("Checking for new songs…");
  try {
    const fresh: Track[] = [];
    let pos: number | null = 0;
    while (pos != null && fresh.length < 1500) {
      const page: Page = await fetchPage(pl.sourceUrl, pos);
      fresh.push(...page.tracks);
      pos = page.nextCursor ?? page.nextOffset ?? null;
    }
    const added = useLibrary.getState().addToPlaylist(id, fresh);
    toast.dismiss(tid);
    if (!added) return void toast.success("Already up to date");
    toast.success(`${added} new song${added > 1 ? "s" : ""} added`);
    const have = useLibrary.getState();
    const added2 = fresh.filter((t) => !t.videoId).map((t) => have.tracks[t.id]).filter((t) => t && !t.videoId);
    if (added2.length) {
      const j = newJob();
      set({ ...INITIAL, phase: "matching", title: pl.name, total: added2.length, playlistId: id });
      j.pagesDone = true;
      enqueue(j, added2);
    }
  } catch (e) {
    toast.dismiss(tid);
    toast.error((e as Error).message || "Couldn't re-sync right now.");
  }
}
