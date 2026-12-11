"use client";
import { useRef, useState } from "react";
import { motion } from "motion/react";
import { TrackArt, Art } from "@/components/ui/Art";
import type { Track } from "@/lib/types";

const STEP = 46;

/** Smooth-scrolling fanned cover-flow stack. Drag, flick, or wheel to browse; tap centre card to play. */
export function CoverFlow({ tracks, fallbackArt, seed, onPlay }: { tracks: Track[]; fallbackArt?: string; seed: string; onPlay: (t: Track) => void }) {
  const items = tracks.slice(0, 24);
  const [c, setC] = useState(Math.min(2, Math.max(0, items.length - 1)));
  const [dragPx, setDragPx] = useState(0);
  const dragging = useRef(false);
  const wheelAccum = useRef(0);
  const maxIdx = Math.max(0, items.length - 1);
  const active = Math.min(c, maxIdx);
  const virtualIndex = Math.max(0, Math.min(maxIdx, active - dragPx / STEP));

  if (!items.length) {
    return <Art src={fallbackArt} seed={seed} className="mx-auto h-44 w-44 rounded-[22px] shadow-big" />;
  }

  return (
    <motion.div
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-label="Playlist artwork"
      className="relative mx-auto h-[200px] w-full max-w-md touch-pan-y select-none outline-none cursor-grab active:cursor-grabbing"
      onPanStart={() => {
        dragging.current = true;
      }}
      onPan={(_, info) => {
        setDragPx(info.offset.x);
      }}
      onPanEnd={(_, info) => {
        const projected = active - (info.offset.x + info.velocity.x * 0.14) / STEP;
        const next = Math.max(0, Math.min(maxIdx, Math.round(projected)));
        setC(next);
        setDragPx(0);
        setTimeout(() => {
          dragging.current = false;
        }, 40);
      }}
      onWheel={(e) => {
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
        if (!delta) return;
        e.preventDefault();
        wheelAccum.current += delta;
        if (Math.abs(wheelAccum.current) >= 36) {
          const step = wheelAccum.current > 0 ? 1 : -1;
          wheelAccum.current = 0;
          setC((v) => Math.max(0, Math.min(maxIdx, v + step)));
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          setC((v) => Math.min(maxIdx, v + 1));
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          setC((v) => Math.max(0, v - 1));
        }
      }}
    >
      {items.map((t, i) => {
        const o = i - virtualIndex;
        const a = Math.abs(o);
        if (a > 4.2) return null;
        const isCenter = Math.abs(i - active) < 0.1;
        return (
          <motion.button
            key={t.id}
            type="button"
            aria-label={isCenter ? `Play ${t.title}` : `Show ${t.title}`}
            onClick={() => {
              if (dragging.current) return;
              if (isCenter) onPlay(t);
              else setC(i);
            }}
            className="absolute left-1/2 top-2 h-[168px] w-[168px] -ml-[84px] overflow-hidden rounded-[22px] shadow-big ring-1 ring-black/10 dark:ring-white/15"
            style={{ zIndex: Math.round(20 - a * 2), pointerEvents: a > 3.2 ? "none" : "auto" }}
            animate={{
              x: o * STEP,
              scale: Math.max(0.55, 1 - a * 0.11),
              rotate: o * 4,
              y: a * 6,
              opacity: a > 3.3 ? 0 : Math.max(0, 1 - a * 0.1),
              filter: `brightness(${Math.max(0.65, 1 - a * 0.08)})`,
            }}
            transition={
              dragPx !== 0
                ? { type: "tween", duration: 0 }
                : { type: "spring", stiffness: 280, damping: 28, mass: 0.85 }
            }
          >
            <TrackArt track={t} lg={isCenter} className="h-full w-full" />
          </motion.button>
        );
      })}
    </motion.div>
  );
}
