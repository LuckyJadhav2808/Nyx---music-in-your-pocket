"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { TrackArt } from "@/components/ui/Art";
import { Art } from "@/components/ui/Art";
import type { Track } from "@/lib/types";

/** Fanned, springy cover-flow stack. Swipe to browse, tap centre card to play it. */
export function CoverFlow({ tracks, fallbackArt, seed, onPlay }: { tracks: Track[]; fallbackArt?: string; seed: string; onPlay: (t: Track) => void }) {
  const items = tracks.slice(0, 9);
  const [c, setC] = useState(Math.min(2, Math.max(0, items.length - 1)));
  const active = Math.min(c, Math.max(0, items.length - 1));

  if (!items.length) {
    return <Art src={fallbackArt} seed={seed} className="mx-auto h-44 w-44 rounded-[22px] shadow-big" />;
  }
  return (
    <motion.div
      className="relative mx-auto h-[200px] w-full max-w-md touch-pan-y select-none"
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.12}
      dragSnapToOrigin
      onDragEnd={(_, i) => {
        if (i.offset.x < -40 || i.velocity.x < -400) setC((v) => Math.min(items.length - 1, v + 1));
        else if (i.offset.x > 40 || i.velocity.x > 400) setC((v) => Math.max(0, v - 1));
      }}
      aria-roledescription="carousel"
      aria-label="Playlist artwork"
    >
      {items.map((t, i) => {
        const o = i - active;
        const a = Math.abs(o);
        return (
          <motion.button
            key={t.id}
            type="button"
            aria-label={o === 0 ? `Play ${t.title}` : `Show ${t.title}`}
            onClick={() => (o === 0 ? onPlay(t) : setC(i))}
            className="absolute left-1/2 top-2 h-[168px] w-[168px] -ml-[84px] overflow-hidden rounded-[22px] shadow-big ring-1 ring-black/10 dark:ring-white/15"
            style={{ zIndex: 20 - a, pointerEvents: a > 3 ? "none" : "auto" }}
            animate={{ x: o * 42, scale: 1 - a * 0.11, rotate: o * 4, y: a * 6, opacity: a > 3 ? 0 : 1 - a * 0.1, filter: `brightness(${1 - a * 0.08})` }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
          >
            <TrackArt track={t} lg={o === 0} className="h-full w-full" />
          </motion.button>
        );
      })}
    </motion.div>
  );
}
