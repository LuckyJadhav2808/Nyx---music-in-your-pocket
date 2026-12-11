"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useQuery } from "@tanstack/react-query";
import { CornerDownLeft, Search } from "lucide-react";
import { useUI } from "@/store/ui";
import { usePlayer } from "@/store/player";
import { useSettings } from "@/store/settings";
import { engine } from "@/player/engine";
import { api } from "@/lib/api";
import { useDebounced } from "@/lib/hooks";
import { setThemeAnimated, resolveDark } from "@/lib/theme";
import { cn } from "@/lib/util";
import type { Track } from "@/lib/types";

interface Cmd {
  id: string;
  group: string;
  label: string;
  hint?: string;
  run: () => void;
}

export function CommandPalette() {
  const open = useUI((s) => s.paletteOpen);
  const setOpen = useUI((s) => s.setPalette);
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  const dq = useDebounced(q.trim(), 300);
  const status = usePlayer((s) => s.status);

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => {
      setQ("");
      setSel(0);
      ref.current?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [open]);

  const songs = useQuery({
    queryKey: ["search", dq.toLowerCase()],
    queryFn: ({ signal }) => api<{ songs: Track[] }>("/api/search", { q: dq }, { signal }),
    enabled: open && dq.length > 2,
  });

  const cmds = useMemo<Cmd[]>(() => {
    const go = (p: string) => () => router.push(p);
    const base: Cmd[] = [
      { id: "home", group: "Go to", label: "Home", run: go("/") },
      { id: "search", group: "Go to", label: "Search", hint: "/", run: go("/search") },
      { id: "library", group: "Go to", label: "Library", run: go("/library") },
      { id: "liked", group: "Go to", label: "Liked songs", run: go("/playlist/liked") },
      { id: "import", group: "Go to", label: "Import a playlist", run: go("/import") },
      { id: "discover", group: "Go to", label: "Discover", run: go("/discover") },
      { id: "settings", group: "Go to", label: "Settings", run: go("/settings") },
      { id: "about", group: "Go to", label: "Help & about", run: go("/about") },
      { id: "playpause", group: "Playback", label: status === "playing" ? "Pause" : "Play", hint: "Space", run: () => engine.toggle() },
      { id: "next", group: "Playback", label: "Next track", hint: "N", run: () => void engine.next() },
      { id: "prev", group: "Playback", label: "Previous track", hint: "P", run: () => void engine.prev() },
      { id: "shuffle", group: "Playback", label: "Toggle shuffle", hint: "S", run: () => engine.toggleShuffle() },
      { id: "repeat", group: "Playback", label: "Cycle repeat mode", hint: "R", run: () => engine.setRepeat() },
      { id: "np", group: "Playback", label: "Open now playing", run: () => useUI.getState().openNowPlaying() },
      { id: "queue", group: "Playback", label: "Show queue", run: () => useUI.getState().openNowPlaying("queue") },
      { id: "theme", group: "Appearance", label: "Toggle light / dark theme", run: () => setThemeAnimated(resolveDark(useSettings.getState().theme) ? "light" : "dark") },
    ];
    const s = q.trim().toLowerCase();
    return s ? base.filter((c) => c.label.toLowerCase().includes(s) || c.group.toLowerCase().includes(s)) : base;
  }, [q, router, status]);

  const trackCmds: Cmd[] = (q.trim().length > 2 ? songs.data?.songs.slice(0, 6) ?? [] : []).map((t, _i, arr) => ({
    id: t.id,
    group: "Songs",
    label: `${t.title} — ${t.artist}`,
    hint: "Play",
    run: () => engine.playTrack(t, arr),
  }));
  const all: Cmd[] = [
    ...(q.trim() ? [{ id: "search-q", group: "Search", label: `Search for “${q.trim()}”`, run: () => router.push(`/search?q=${encodeURIComponent(q.trim())}`) }] : []),
    ...trackCmds,
    ...cmds,
  ];
  const run = (c?: Cmd) => {
    if (!c) return;
    setOpen(false);
    setTimeout(c.run, 60);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-start justify-center p-4 pt-[12dvh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button aria-label="Close" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <motion.div role="dialog" aria-label="Command palette" className="card relative w-full max-w-xl overflow-hidden" initial={{ scale: 0.96, y: -10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97, opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 32 }}>
            <div className="flex items-center gap-3 border-b border-line px-5">
              <Search size={18} className="text-muted" />
              <input
                ref={ref}
                value={q}
                onChange={(e) => { setQ(e.target.value); setSel(0); }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(all.length - 1, s + 1)); }
                  else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
                  else if (e.key === "Enter") run(all[sel]);
                  else if (e.key === "Escape") setOpen(false);
                }}
                placeholder="Type a command or search for a song…"
                aria-label="Command"
                className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
              />
              <kbd className="rounded-md bg-surface2 px-1.5 py-0.5 text-[11px] text-muted">esc</kbd>
            </div>
            <ul className="max-h-[50dvh] overflow-y-auto p-2" role="listbox">
              {all.map((c, i) => (
                <li key={c.id + i} role="option" aria-selected={i === sel}>
                  {(i === 0 || all[i - 1].group !== c.group) && <p className="eyebrow px-3 pb-1 pt-3">{c.group}</p>}
                  <button onMouseEnter={() => setSel(i)} onClick={() => run(c)} className={cn("flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-[14px] font-medium", i === sel && "bg-accent text-accentfg")}>
                    <span className="truncate">{c.label}</span>
                    {c.hint ? <kbd className={cn("rounded-md px-1.5 py-0.5 text-[11px]", i === sel ? "bg-white/20" : "bg-surface2 text-muted")}>{c.hint}</kbd> : i === sel ? <CornerDownLeft size={14} /> : null}
                  </button>
                </li>
              ))}
              {all.length === 0 && <li className="p-6 text-center text-sm text-muted">No matches</li>}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
