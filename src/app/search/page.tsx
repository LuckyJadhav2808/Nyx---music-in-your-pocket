"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Clock, Play, Search as SearchIcon, TrendingUp, X } from "lucide-react";
import { api } from "@/lib/api";
import { useDebounced } from "@/lib/hooks";
import { useLibrary } from "@/store/library";
import { engine } from "@/player/engine";
import { TrackRow } from "@/components/ui/TrackRow";
import { Art, TrackArt } from "@/components/ui/Art";
import { EmptyState } from "@/components/ui/Empty";
import type { Track } from "@/lib/types";

interface SearchData {
  songs: Track[];
  artists: { id: string; name: string; image?: string }[];
  playlists: { id: string; title: string; thumb?: string; count?: number; channel?: string }[];
  suggestions: string[];
}

const TRENDING = ["Dua Lipa", "The Weeknd", "Tame Impala", "Arctic Monkeys", "Billie Eilish", "Daft Punk"];

function SearchInner() {
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [submitted, setSubmitted] = useState(params.get("q") ?? "");
  const dq = useDebounced(q.trim(), 300);
  const recents = useLibrary((s) => s.searches);
  const addSearch = useLibrary((s) => s.addSearch);
  const clearSearches = useLibrary((s) => s.clearSearches);

  useEffect(() => {
    const p = params.get("q");
    if (!p) return;
    const id = requestAnimationFrame(() => {
      setQ(p);
      setSubmitted(p);
    });
    return () => cancelAnimationFrame(id);
  }, [params]);

  const results = useQuery({
    queryKey: ["search", dq.toLowerCase()],
    queryFn: ({ signal }) => api<SearchData>("/api/search", { q: dq }, { signal }),
    enabled: dq.length > 1,
  });
  const sugg = useQuery({
    queryKey: ["suggest", q.trim().toLowerCase()],
    queryFn: ({ signal }) => api<{ suggestions: string[] }>("/api/search", { q: q.trim(), mode: "suggest" }, { signal }),
    enabled: q.trim().length > 1 && q.trim() !== submitted,
    staleTime: 3600_000,
  });

  const commit = (v: string) => {
    setQ(v);
    setSubmitted(v);
    addSearch(v);
  };
  const data = results.data;
  const songs = data?.songs ?? [];
  const top = songs[0];
  const showSugg = q.trim().length > 1 && q.trim() !== submitted && (sugg.data?.suggestions.length ?? 0) > 0;

  return (
    <div className="pt-2">
      <p className="eyebrow">Find anything</p>
      <h1 className="mb-4 text-[34px] font-extrabold leading-tight tracking-tight">Search</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) commit(q.trim());
          (document.activeElement as HTMLElement | null)?.blur();
        }}
        className="relative"
      >
        <SearchIcon size={19} className="absolute left-5 top-1/2 -translate-y-1/2 text-muted" />
        <input
          id="search-input"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Songs, artists, playlists…"
          aria-label="Search"
          autoComplete="off"
          enterKeyHint="search"
          className="h-14 w-full rounded-full bg-surface pl-12 pr-12 text-[16px] font-medium shadow-soft outline-none ring-accent placeholder:text-muted focus:ring-2"
        />
        {q && (
          <button type="button" aria-label="Clear" onClick={() => { setQ(""); setSubmitted(""); }} className="press absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-surface2">
            <X size={16} />
          </button>
        )}
      </form>

      {showSugg && (
        <ul className="card mt-3 overflow-hidden p-1.5">
          {sugg.data!.suggestions.map((s) => (
            <li key={s}>
              <button onClick={() => commit(s)} className="flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left text-[15px] hover:bg-surface2">
                <SearchIcon size={15} className="text-muted" /> {s}
              </button>
            </li>
          ))}
        </ul>
      )}

      {dq.length <= 1 && (
        <div className="mt-6 space-y-7">
          {recents.length > 0 && (
            <section>
              <div className="mb-2 flex items-center justify-between">
                <p className="eyebrow">Recent</p>
                <button onClick={clearSearches} className="text-xs font-semibold text-muted">Clear</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recents.map((r) => (
                  <button key={r} onClick={() => commit(r)} className="press flex h-10 items-center gap-1.5 rounded-full bg-surface px-4 text-sm font-medium shadow-soft">
                    <Clock size={14} className="text-muted" /> {r}
                  </button>
                ))}
              </div>
            </section>
          )}
          <section>
            <p className="eyebrow mb-2">Trending searches</p>
            <div className="flex flex-wrap gap-2">
              {TRENDING.map((r) => (
                <button key={r} onClick={() => commit(r)} className="press flex h-10 items-center gap-1.5 rounded-full bg-surface px-4 text-sm font-medium shadow-soft">
                  <TrendingUp size={14} className="text-accenttext" /> {r}
                </button>
              ))}
            </div>
          </section>
          <EmptyState kind="search" title="What are you in the mood for?" text="Search a song or artist, or paste a playlist link on the Import tab." />
        </div>
      )}

      {dq.length > 1 && (
        <div className="mt-6 space-y-8">
          {results.isLoading && (
            <div className="space-y-3" aria-busy>
              <div className="skeleton h-28" />
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="skeleton h-14" />
              ))}
            </div>
          )}
          {results.isError && (
            <EmptyState kind="lost" title="Search hiccup" text={(results.error as Error).message}>
              <button onClick={() => void results.refetch()} className="press h-11 rounded-full bg-accent px-6 text-sm font-semibold text-accentfg">Retry</button>
            </EmptyState>
          )}
          {data && songs.length === 0 && !results.isLoading && <EmptyState kind="search" title="No songs found" text={`Nothing matched “${dq}”. Try fewer words or a different spelling.`} />}

          {top && (
            <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <p className="eyebrow mb-2">Top result</p>
              <button onClick={() => engine.playTrack(top, songs)} className="card press flex w-full items-center gap-4 p-3 text-left">
                <TrackArt track={top} className="h-20 w-20 shrink-0 rounded-[20px]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xl font-extrabold">{top.title}</p>
                  <p className="truncate text-muted">{top.artist} · Song</p>
                </div>
                <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-accentfg">
                  <Play size={20} fill="currentColor" className="ml-0.5" />
                </span>
              </button>
            </motion.section>
          )}

          {songs.length > 0 && (
            <section>
              <p className="eyebrow mb-2">Songs</p>
              <div className="space-y-0.5">
                {songs.slice(0, 20).map((t) => (
                  <TrackRow key={t.id} track={t} context={songs} />
                ))}
              </div>
            </section>
          )}

          {data && data.artists.length > 0 && (
            <section>
              <p className="eyebrow mb-3">Artists</p>
              <div className="no-scrollbar -mx-5 flex gap-4 overflow-x-auto px-5">
                {data.artists.map((a) => (
                  <button key={a.id} onClick={() => commit(a.name)} className="press w-24 shrink-0 text-center">
                    <Art src={a.image?.startsWith("//") ? `https:${a.image}` : a.image} seed={a.id} className="mx-auto h-24 w-24 rounded-full shadow-soft" />
                    <p className="mt-2 truncate text-sm font-semibold">{a.name}</p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {data && data.playlists.length > 0 && (
            <section>
              <p className="eyebrow mb-3">Playlists</p>
              <div className="no-scrollbar -mx-5 flex gap-4 overflow-x-auto px-5 pb-2">
                {data.playlists.map((p) => (
                  <Link key={p.id} href={`/import?url=${encodeURIComponent(`https://www.youtube.com/playlist?list=${p.id}`)}`} className="press w-40 shrink-0">
                    <Art src={p.thumb} seed={p.id} className="h-40 w-40 rounded-[26px] shadow-soft" />
                    <p className="mt-2 line-clamp-2 text-sm font-semibold leading-tight">{p.title}</p>
                    <p className="truncate text-xs text-muted">{p.count ? `${p.count} songs · ` : ""}Tap to import</p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="skeleton mt-10 h-14" />}>
      <SearchInner />
    </Suspense>
  );
}
