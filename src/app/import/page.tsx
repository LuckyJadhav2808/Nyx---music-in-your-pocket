"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { ClipboardPaste, ListPlus, Link2, Music, PartyPopper, Play, RefreshCw, X } from "lucide-react";
import { cancelImport, importTracks, parsePasted, resetImport, resumeMatching, startImport, useImport } from "@/lib/importer";
import { decodeShare } from "@/lib/menus";
import { useLibrary } from "@/store/library";
import { engine } from "@/player/engine";
import { Art } from "@/components/ui/Art";
import { cn } from "@/lib/util";

type Tab = "link" | "paste" | "new";

const CONFETTI_BITS = Array.from({ length: 22 }, (_, i) => {
  const r1 = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
  const r2 = ((Math.sin(i * 78.233) * 43758.5453) % 1 + 1) % 1;
  const r3 = ((Math.sin(i * 45.164) * 43758.5453) % 1 + 1) % 1;
  return { a: (i / 22) * Math.PI * 2 + r1 * 0.4, d: 90 + r2 * 90, c: ["#2a2e86", "#c9a24a", "#7a7fd6", "#f2b8c6", "#6fd0b5"][i % 5], r: r3 * 360 };
});

function Confetti() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-10 flex justify-center" aria-hidden>
      {CONFETTI_BITS.map((b, i) => (
        <motion.span key={i} className="absolute h-2.5 w-1.5 rounded-sm" style={{ background: b.c }} initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }} animate={{ x: Math.cos(b.a) * b.d, y: Math.sin(b.a) * b.d + 40, opacity: 0, rotate: b.r }} transition={{ duration: 1.3, ease: "easeOut" }} />
      ))}
    </div>
  );
}

function Progress() {
  const s = useImport();
  const router = useRouter();
  const lib = useLibrary();
  if (s.phase === "idle") return null;
  const pct = s.total ? Math.min(100, Math.round(((s.matched + s.failed) / s.total) * 100)) : 0;
  const pl = s.playlistId ? lib.plTracks[s.playlistId] ?? [] : [];
  const playAll = (shuffle = false) => {
    const tracks = pl.map((i) => lib.tracks[i]).filter(Boolean);
    engine.playQueue(tracks, 0, { shuffle });
  };

  if (s.phase === "error") {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card mt-6 p-5" role="alert">
        <p className="eyebrow">Hmm, that didn&apos;t work</p>
        <p className="mt-1 text-lg font-bold leading-snug">{s.error}</p>
        {s.errorMeta?.title && <p className="mt-1 text-sm text-muted">We found “{s.errorMeta.title}” but couldn&apos;t read its songs.</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={() => s.url && void startImport(s.url)} className="press flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accentfg">
            <RefreshCw size={16} /> Retry
          </button>
          {s.errorCode === "spotify_unavailable" && (
            <>
              <button onClick={() => { resetImport(); window.dispatchEvent(new CustomEvent("nyx-tab", { detail: { tab: "paste", name: s.errorMeta?.title } })); }} className="press h-11 rounded-full bg-surface2 px-5 text-sm font-semibold">
                Paste your song list
              </button>
              <button onClick={() => { resetImport(); window.dispatchEvent(new CustomEvent("nyx-tab", { detail: { tab: "link", clear: true } })); }} className="press h-11 rounded-full bg-surface2 px-5 text-sm font-semibold">
                Import a YouTube playlist instead
              </button>
            </>
          )}
        </div>
      </motion.div>
    );
  }

  const done = s.phase === "done";
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card relative mt-6 overflow-hidden p-5" aria-live="polite">
      {done && <Confetti />}
      <div className="flex items-center gap-4">
        <Art src={s.cover} seed={s.title || "import"} className="h-20 w-20 shrink-0 rounded-[22px] shadow-soft" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow">{done ? "All set" : s.phase === "paused" ? "Paused" : s.phase === "reading" ? "Reading link…" : "Matching songs"}</p>
          <p className="truncate text-xl font-extrabold">{s.title || "Fetching playlist"}</p>
          <p className="text-sm text-muted">
            {done ? (
              <span className="inline-flex items-center gap-1.5"><PartyPopper size={14} /> {pl.length} songs ready{s.failed ? ` · ${s.failed} need a manual pick` : ""}</span>
            ) : (
              `${s.matched + s.failed} of ${s.total || "…"} songs`
            )}
          </p>
        </div>
      </div>
      {!done && (
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <motion.div className="h-full rounded-full bg-accent" animate={{ width: `${s.phase === "reading" ? 6 : pct}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
        </div>
      )}
      {s.note && !done && <p className="mt-2 text-xs text-muted">{s.note}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {s.playlistId && pl.length > 0 && (
          <button onClick={() => playAll()} className="press flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accentfg">
            <Play size={16} fill="currentColor" /> {done ? "Play" : "Play now"}
          </button>
        )}
        {s.playlistId && (
          <button onClick={() => router.push(`/playlist/${s.playlistId}`)} className="press h-11 rounded-full bg-surface2 px-5 text-sm font-semibold">
            Open playlist
          </button>
        )}
        {(s.phase === "matching" || s.phase === "reading") && (
          <button onClick={cancelImport} className="press flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-muted">
            <X size={15} /> Cancel
          </button>
        )}
        {s.phase === "paused" && s.playlistId && (
          <button onClick={() => resumeMatching(s.playlistId!)} className="press h-11 rounded-full bg-surface2 px-5 text-sm font-semibold">
            Resume
          </button>
        )}
        {done && (
          <button onClick={resetImport} className="press h-11 rounded-full px-4 text-sm font-semibold text-muted">
            Import another
          </button>
        )}
      </div>
    </motion.div>
  );
}

function ImportInner() {
  const params = useSearchParams();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("link");
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const phase = useImport((s) => s.phase);
  const started = useRef(false);
  const shared = useMemo(() => {
    const s = params.get("s");
    return s ? decodeShare(s) : null;
  }, [params]);
  const parsed = useMemo(() => parsePasted(text), [text]);
  const busy = phase === "reading" || phase === "matching";

  useEffect(() => {
    const fromQuery = params.get("url") ?? params.get("text")?.match(/https?:\/\/\S+/)?.[0];
    if (fromQuery && !started.current) {
      started.current = true;
      setUrl(fromQuery);
      void startImport(fromQuery);
    }
  }, [params]);

  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent).detail as { tab: Tab; name?: string; clear?: boolean };
      setTab(d.tab);
      if (d.name) setName(d.name);
      if (d.clear) setUrl("");
    };
    window.addEventListener("nyx-tab", h);
    return () => window.removeEventListener("nyx-tab", h);
  }, []);

  const go = () => {
    const u = url.trim();
    if (!u) return;
    if (!/^https?:\/\//i.test(u)) return void toast("Paste a full Spotify or YouTube link (starting with https://)");
    void startImport(u);
  };

  return (
    <div className="pt-2">
      <p className="eyebrow">Bring your music</p>
      <h1 className="mb-1 text-[34px] font-extrabold leading-tight tracking-tight">Import a playlist</h1>
      <p className="mb-5 text-[15px] text-muted">Paste a Spotify or YouTube link — we&apos;ll find every song and keep it all on your device.</p>

      {shared && (
        <div className="card mb-5 p-5">
          <p className="eyebrow">Shared with you</p>
          <p className="text-xl font-extrabold">{shared.name}</p>
          <p className="text-sm text-muted">{shared.tracks.length} songs</p>
          <button
            onClick={() => {
              const id = importTracks(shared.name, shared.tracks, { source: "shared" });
              router.replace(`/playlist/${id}`);
            }}
            className="press mt-3 h-11 rounded-full bg-accent px-6 text-sm font-semibold text-accentfg"
          >
            Add to my library
          </button>
        </div>
      )}

      <div role="tablist" className="mb-4 flex rounded-full bg-surface2 p-1">
        {([["link", "Link", Link2], ["paste", "Paste list", ClipboardPaste], ["new", "Empty", ListPlus]] as const).map(([k, l, Icon]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("relative flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition-colors", tab === k ? "text-ink" : "text-muted")}>
            {tab === k && <motion.span layoutId="imp-tab" className="absolute inset-0 rounded-full bg-surface shadow-soft" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
            <span className="relative flex items-center gap-1.5"><Icon size={15} /> {l}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {tab === "link" && (
          <motion.div key="link" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} transition={{ duration: 0.16 }}>
            <form onSubmit={(e) => { e.preventDefault(); go(); }} className="space-y-3">
              <div className="relative">
                <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://open.spotify.com/playlist/…" aria-label="Playlist link" inputMode="url" autoCapitalize="off" autoCorrect="off" className="h-14 w-full rounded-full bg-surface pl-5 pr-14 text-[15px] shadow-soft outline-none ring-accent placeholder:text-muted focus:ring-2" />
                <button type="button" aria-label="Paste from clipboard" onClick={async () => { try { setUrl(await navigator.clipboard.readText()); } catch { toast("Long-press the field to paste"); } }} className="press absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-surface2">
                  <ClipboardPaste size={17} />
                </button>
              </div>
              <button disabled={busy || !url.trim()} className="press h-14 w-full rounded-full bg-accent text-[15px] font-bold text-accentfg shadow-soft disabled:opacity-50">
                {busy ? "Importing…" : "Import"}
              </button>
            </form>
            <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-muted">
              {["Spotify playlist", "Spotify album", "Spotify track", "YouTube playlist", "YouTube video"].map((c) => (
                <span key={c} className="flex items-center gap-1 rounded-full bg-surface px-3 py-1.5 shadow-soft"><Music size={11} /> {c}</span>
              ))}
            </div>
          </motion.div>
        )}
        {tab === "paste" && (
          <motion.div key="paste" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} transition={{ duration: 0.16 }} className="space-y-3">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Playlist name" aria-label="Playlist name" className="h-12 w-full rounded-full bg-surface px-5 text-[15px] shadow-soft outline-none ring-accent focus:ring-2" />
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} aria-label="Song list" placeholder={"One song per line:\nDaft Punk - Get Lucky\nFleetwood Mac - Dreams"} className="w-full rounded-3xl bg-surface p-4 text-[15px] shadow-soft outline-none ring-accent placeholder:text-muted focus:ring-2" />
            <button disabled={!parsed.length || busy} onClick={() => importTracks(name.trim() || "Pasted playlist", parsed)} className="press h-14 w-full rounded-full bg-accent text-[15px] font-bold text-accentfg shadow-soft disabled:opacity-50">
              Import {parsed.length || ""} song{parsed.length === 1 ? "" : "s"}
            </button>
          </motion.div>
        )}
        {tab === "new" && (
          <motion.div key="new" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} transition={{ duration: 0.16 }} className="space-y-3">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name your playlist" aria-label="New playlist name" className="h-14 w-full rounded-full bg-surface px-5 text-[15px] shadow-soft outline-none ring-accent focus:ring-2" />
            <button disabled={!name.trim()} onClick={() => router.push(`/playlist/${useLibrary.getState().createPlaylist(name)}`)} className="press h-14 w-full rounded-full bg-accent text-[15px] font-bold text-accentfg shadow-soft disabled:opacity-50">
              Create playlist
            </button>
            <p className="text-center text-sm text-muted">Then add songs from <Link href="/search" className="font-semibold text-accenttext underline">Search</Link> or any track menu.</p>
          </motion.div>
        )}
      </AnimatePresence>

      <Progress />
    </div>
  );
}

export default function ImportPage() {
  return (
    <Suspense fallback={<div className="skeleton mt-10 h-40" />}>
      <ImportInner />
    </Suspense>
  );
}
