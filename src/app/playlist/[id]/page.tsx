"use client";
import { memo, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Virtuoso } from "react-virtuoso";
import { toast } from "sonner";
import { Check, CheckSquare, Download, Heart, LayoutGrid, List, ListPlus, MoreHorizontal, Pause, Play, RefreshCw, Search, Shuffle, SkipBack, SkipForward, Trash2, X } from "lucide-react";
import { resolveList, useLibrary } from "@/store/library";
import { currentTrack, usePlayer } from "@/store/player";
import { engine } from "@/player/engine";
import { resumeMatching, resyncPlaylist } from "@/lib/importer";
import { openPlaylistMenu } from "@/lib/playlistMenu";
import { openAddToPlaylist, openTrackMenu } from "@/lib/menus";
import { useLongPress } from "@/lib/hooks";
import { cn, fmtTotal } from "@/lib/util";
import { CoverFlow } from "@/components/CoverFlow";
import { TrackArt } from "@/components/ui/Art";
import { TrackRow } from "@/components/ui/TrackRow";
import { Equalizer } from "@/components/ui/Equalizer";
import { EmptyState } from "@/components/ui/Empty";
import type { Track } from "@/lib/types";

const Tile = memo(function Tile({ track, n, context, selectMode, selected, onSelect, onRemove }: { track: Track; n: number; context: Track[]; selectMode: boolean; selected: boolean; onSelect: () => void; onRemove?: () => void }) {
  const active = usePlayer((s) => currentTrack(s)?.id === track.id);
  const playing = usePlayer((s) => s.status === "playing");
  const lp = useLongPress(() => !selectMode && openTrackMenu(track, { context, onRemove }));
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(n, 12) * 0.025 }} className="cv-auto">
      <button
        {...lp.bind}
        onClick={() => {
          if (lp.wasLong()) return;
          if (selectMode) return onSelect();
          active ? engine.toggle() : engine.playTrack(track, context);
        }}
        aria-label={`${n}. ${track.title} by ${track.artist}`}
        className={cn("press relative block aspect-square w-full overflow-hidden rounded-[18px] shadow-soft", active && "ring-2 ring-accent ring-offset-2 ring-offset-bg")}
      >
        <TrackArt track={track} className="h-full w-full" />
        <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-black/40 to-transparent" />
        <span className="absolute left-2.5 top-1.5 text-[28px] font-black leading-none tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.55)]">{n}</span>
        {active && <span className="absolute bottom-2.5 right-2.5 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white"><Equalizer playing={playing} /></span>}
        {selectMode && (
          <span className={cn("absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full border-2", selected ? "border-accent bg-accent text-accentfg" : "border-white bg-black/30 text-transparent")}>
            <Check size={15} />
          </span>
        )}
      </button>
      <p className="mt-1.5 truncate px-1 text-[13px] font-semibold">{track.title}</p>
      <p className="truncate px-1 text-xs text-muted">{track.artist}</p>
    </motion.div>
  );
});

export default function PlaylistPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const ready = useLibrary((s) => s.ready);
  const tracks = useLibrary((s) => s.tracks);
  const playlists = useLibrary((s) => s.playlists);
  const plTracks = useLibrary((s) => s.plTracks);
  const likes = useLibrary((s) => s.likes);
  const history = useLibrary((s) => s.history);
  const cur = usePlayer(currentTrack);
  const status = usePlayer((s) => s.status);
  const [q, setQ] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selectMode, setSelectMode] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());

  useEffect(() => {
    const v = localStorage.getItem("nyx-view");
    if (v !== "list" && v !== "grid") return;
    const id = requestAnimationFrame(() => setView(v));
    return () => cancelAnimationFrame(id);
  }, []);
  const setV = (v: "grid" | "list") => {
    setView(v);
    localStorage.setItem("nyx-view", v);
  };

  const list = useMemo(() => resolveList({ tracks, playlists, plTracks, likes, history }, id), [tracks, playlists, plTracks, likes, history, id]);
  const pl = list?.playlist;
  const rows = useMemo(() => {
    const all = (list?.tracks ?? []).map((t, i) => ({ t, i }));
    const s = q.trim().toLowerCase();
    return s ? all.filter(({ t }) => `${t.title} ${t.artist}`.toLowerCase().includes(s)) : all;
  }, [list, q]);
  const ctx = useMemo(() => rows.map((r) => r.t), [rows]);

  if (!ready) return <div className="skeleton mx-auto mt-10 h-64 w-64 rounded-[32px]" />;
  if (!list)
    return (
      <EmptyState kind="lost" title="Playlist not found" text="It may have been deleted. You can find everything else in your library.">
        <Link href="/library" className="press inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-semibold text-accentfg">Go to library</Link>
      </EmptyState>
    );

  const all = list.tracks;
  const inList = !!cur && all.some((t) => t.id === cur.id);
  const playing = status === "playing" || status === "buffering" || status === "loading";
  const unmatched = all.filter((t) => !t.videoId).length;
  const total = all.reduce((a, t) => a + (t.duration ?? 0), 0);
  const virtual = !!list.virtual;

  const mainPlay = () => {
    if (inList && playing) return void engine.toggle();
    if (inList) return engine.resume();
    engine.playQueue(all, 0);
  };
  const removeIds = (ids: string[]) => {
    if (virtual) {
      if (id === "liked") ids.forEach((tid) => tracks[tid] && useLibrary.getState().toggleLike(tracks[tid]));
      return;
    }
    const prev = plTracks[id] ?? [];
    useLibrary.getState().removeFromPlaylist(id, ids);
    toast(`Removed ${ids.length} song${ids.length > 1 ? "s" : ""}`, { action: { label: "Undo", onClick: () => useLibrary.getState().reorderPlaylist(id, prev) }, duration: 6000 });
  };
  const toggleSel = (tid: string) =>
    setSel((s) => {
      const n = new Set(s);
      n.has(tid) ? n.delete(tid) : n.add(tid);
      return n;
    });
  const selected = all.filter((t) => sel.has(t.id));
  const exitSelect = () => {
    setSelectMode(false);
    setSel(new Set());
  };
  const exportSel = () => {
    const txt = selected.map((t) => `${t.artist} - ${t.title}`).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([txt], { type: "text/plain" }));
    a.download = `${list.name}.txt`;
    a.click();
    toast.success("Exported as a song list");
  };
  const moveExtra = (i: number) =>
    virtual || q
      ? undefined
      : [
          { label: "Move up", run: () => useLibrary.getState().movePlaylistTrack(id, i, i - 1) },
          { label: "Move down", run: () => useLibrary.getState().movePlaylistTrack(id, i, i + 1) },
          { label: "Move to top", run: () => useLibrary.getState().movePlaylistTrack(id, i, 0) },
        ];

  const sub = [pl?.year, `${all.length} track${all.length === 1 ? "" : "s"}`, total ? fmtTotal(total) : null].filter(Boolean).join(" · ");

  return (
    <div className="pt-1">
      <div className="flex justify-center">
        <Link href="/import" className="press flex h-8 items-center gap-1.5 rounded-full bg-surface2 px-3.5 text-[11.5px] font-semibold text-muted ring-1 ring-line">
          <ListPlus size={13} className="text-accenttext" /> Import playlist
        </Link>
      </div>

      <div className="mt-4">
        <CoverFlow tracks={all} fallbackArt={pl?.art} seed={id} onPlay={(t) => engine.playTrack(t, all)} />
      </div>

      <div className="mt-1 text-center">
        <p className="text-[12px] font-medium text-muted">{pl?.artist ?? list.eyebrow}</p>
        <h1 className="mx-auto mt-0.5 max-w-lg text-[20px] font-extrabold leading-tight tracking-tight text-ink">{list.name}</h1>
        <p className="mt-0.5 text-[11.5px] text-muted">{sub}</p>
      </div>

      <div className="mt-4 flex items-center justify-center">
        <div className="flex items-center gap-1 rounded-full bg-surface2 px-2 py-1 ring-1 ring-line">
          <button aria-label="Previous" onClick={() => void engine.prev()} className="press grid h-9 w-9 place-items-center rounded-full text-ink">
            <SkipBack size={15} fill="currentColor" />
          </button>
          <button aria-label={inList && playing ? "Pause" : "Play"} onClick={mainPlay} disabled={!all.length} className="press grid h-9 w-9 place-items-center rounded-full bg-surface text-ink shadow-soft disabled:opacity-40">
            {inList && playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" className="ml-0.5" />}
          </button>
          <button aria-label="Next" onClick={() => void engine.next()} className="press grid h-9 w-9 place-items-center rounded-full text-ink">
            <SkipForward size={15} fill="currentColor" />
          </button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <button onClick={() => engine.playQueue(all, 0, { shuffle: true })} disabled={!all.length} className="press flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-sm font-semibold shadow-soft disabled:opacity-40"><Shuffle size={15} /> Shuffle</button>
        <button onClick={() => (selectMode ? exitSelect() : setSelectMode(true))} aria-pressed={selectMode} className={cn("press flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold shadow-soft", selectMode ? "bg-accent text-accentfg" : "bg-surface")}><CheckSquare size={15} /> Select</button>
        <button aria-label="Grid view" aria-pressed={view === "grid"} onClick={() => setV("grid")} className={cn("press grid h-10 w-10 place-items-center rounded-full shadow-soft", view === "grid" ? "bg-accent text-accentfg" : "bg-surface")}><LayoutGrid size={16} /></button>
        <button aria-label="List view" aria-pressed={view === "list"} onClick={() => setV("list")} className={cn("press grid h-10 w-10 place-items-center rounded-full shadow-soft", view === "list" ? "bg-accent text-accentfg" : "bg-surface")}><List size={16} /></button>
        {pl?.sourceUrl && <button aria-label="Re-sync" onClick={() => void resyncPlaylist(id)} className="press grid h-10 w-10 place-items-center rounded-full bg-surface shadow-soft"><RefreshCw size={16} /></button>}
        <button aria-label="More options" onClick={() => openPlaylistMenu(id, { after: () => router.replace("/library") })} className="press grid h-10 w-10 place-items-center rounded-full bg-surface shadow-soft"><MoreHorizontal size={17} /></button>
      </div>

      {all.length > 6 && (
        <div className="relative mt-4">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search in playlist" aria-label="Search in playlist" className="h-12 w-full rounded-full bg-surface pl-11 pr-4 text-sm shadow-soft outline-none ring-accent focus:ring-2" />
        </div>
      )}

      {unmatched > 0 && !virtual && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-accent/10 px-4 py-3 text-sm">
          <span>{unmatched} song{unmatched > 1 ? "s" : ""} still need a YouTube match — they&apos;ll match as you play.</span>
          <button onClick={() => resumeMatching(id)} className="press shrink-0 rounded-full bg-accent px-4 py-2 text-xs font-bold text-accentfg">Match now</button>
        </div>
      )}

      {all.length === 0 ? (
        <EmptyState kind={id === "liked" ? "heart" : "library"} title={id === "liked" ? "No liked songs yet" : "Nothing here yet"} text={id === "liked" ? "Tap the heart on any song and it lands here." : "Add songs from Search, or import a playlist link to fill it up."}>
          {id !== "liked" && <Link href="/search" className="press inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-semibold text-accentfg">Find songs</Link>}
        </EmptyState>
      ) : view === "grid" ? (
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {rows.map(({ t, i }) => (
            <Tile key={t.id} track={t} n={i + 1} context={ctx} selectMode={selectMode} selected={sel.has(t.id)} onSelect={() => toggleSel(t.id)} onRemove={virtual && id !== "liked" ? undefined : () => removeIds([t.id])} />
          ))}
        </div>
      ) : (
        <div className="mt-4">
          <Virtuoso
            useWindowScroll
            data={rows}
            computeItemKey={(_, r) => r.t.id}
            increaseViewportBy={400}
            itemContent={(_, r) => (
              <TrackRow track={r.t} index={r.i} context={ctx} selectMode={selectMode} selected={sel.has(r.t.id)} onSelect={() => toggleSel(r.t.id)} onRemove={virtual && id !== "liked" ? undefined : () => removeIds([r.t.id])} removeLabel={id === "liked" ? "Unlike" : "Remove from playlist"} extra={moveExtra(r.i)} />
            )}
          />
        </div>
      )}
      {q && rows.length === 0 && <p className="py-10 text-center text-muted">No songs match “{q}”.</p>}

      {selectMode && (
        <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="glass fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+160px)] z-50 mx-auto flex max-w-md items-center gap-1 rounded-full p-2 shadow-big ring-1 ring-line lg:bottom-24">
          <span className="pl-3 pr-1 text-sm font-bold tabular-nums">{sel.size}</span>
          <button className="press mr-auto text-xs text-muted" onClick={() => setSel(sel.size === all.length ? new Set() : new Set(all.map((t) => t.id)))}>{sel.size === all.length ? "none" : "all"}</button>
          <button aria-label="Add to queue" disabled={!sel.size} onClick={() => { engine.addManyToEnd(selected); exitSelect(); }} className="press grid h-11 w-11 place-items-center rounded-full disabled:opacity-40"><ListPlus size={18} /></button>
          <button aria-label="Duplicate to new playlist" disabled={!sel.size} onClick={() => { openAddToPlaylist(selected); exitSelect(); }} className="press grid h-11 w-11 place-items-center rounded-full disabled:opacity-40"><Heart size={18} /></button>
          <button aria-label="Export selected" disabled={!sel.size} onClick={exportSel} className="press grid h-11 w-11 place-items-center rounded-full disabled:opacity-40"><Download size={18} /></button>
          {!(virtual && id !== "liked") && <button aria-label="Remove selected" disabled={!sel.size} onClick={() => { removeIds(selected.map((t) => t.id)); exitSelect(); }} className="press grid h-11 w-11 place-items-center rounded-full text-red-600 disabled:opacity-40"><Trash2 size={18} /></button>}
          <button aria-label="Done" onClick={exitSelect} className="press grid h-11 w-11 place-items-center rounded-full bg-surface2"><X size={18} /></button>
        </motion.div>
      )}
    </div>
  );
}
