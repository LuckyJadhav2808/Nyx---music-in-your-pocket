"use client";
import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchLyrics, type LyricLine } from "@/lib/lyrics";
import { useProgress } from "@/store/player";
import { engine } from "@/player/engine";
import { EmptyState } from "@/components/ui/Empty";
import { cn } from "@/lib/util";
import type { Track } from "@/lib/types";

function activeIndex(lines: LyricLine[], pos: number) {
  let lo = 0, hi = lines.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].t <= pos + 0.25) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

function Synced({ lines }: { lines: LyricLine[] }) {
  const idx = useProgress((s) => activeIndex(lines, s.position));
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const userScroll = useRef(0);
  useEffect(() => {
    if (Date.now() - userScroll.current < 3000) return;
    refs.current[idx]?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [idx]);
  return (
    <div className="space-y-1 py-24" onWheel={() => (userScroll.current = Date.now())} onTouchMove={() => (userScroll.current = Date.now())}>
      {lines.map((l, i) => (
        <button key={i} ref={(el) => { refs.current[i] = el; }} onClick={() => engine.seek(l.t)} className={cn("block w-full origin-left text-left text-[26px] font-extrabold leading-tight transition-all duration-300", i === idx ? "scale-100 text-ink" : i < idx ? "scale-[0.97] text-muted/50" : "scale-[0.97] text-muted/70")}>
          {l.text || "♪"}
        </button>
      ))}
    </div>
  );
}

export function Lyrics({ track }: { track: Track }) {
  const q = useQuery({ queryKey: ["lyrics", track.id], queryFn: ({ signal }) => fetchLyrics(track, signal), staleTime: Infinity });
  if (q.isLoading) return <div className="space-y-3 py-6">{[80, 60, 90, 50, 70].map((w, i) => <div key={i} className="skeleton h-7" style={{ width: `${w}%` }} />)}</div>;
  const d = q.data;
  if (!d) return <EmptyState kind="lyrics" title="No lyrics for this one" text="We couldn't find lyrics for this track. Some songs just don't have them yet." />;
  if (d.synced) return <Synced lines={d.synced} />;
  return <pre className="whitespace-pre-wrap py-6 font-sans text-xl font-bold leading-relaxed">{d.plain}</pre>;
}
