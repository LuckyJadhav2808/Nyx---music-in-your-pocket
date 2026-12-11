"use client";
import { useEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue, useTransform, type MotionValue } from "motion/react";
import { TrackArt, Art } from "@/components/ui/Art";
import type { Track } from "@/lib/types";

const STEP = 46;

function CoverCard({
  track,
  index,
  virtualIndex,
  active,
  dragging,
  onSelect,
  onPlay,
}: {
  track: Track;
  index: number;
  virtualIndex: MotionValue<number>;
  active: number;
  dragging: React.RefObject<boolean>;
  onSelect: (i: number) => void;
  onPlay: (t: Track) => void;
}) {
  const x = useTransform(virtualIndex, (v) => (index - v) * STEP);
  const scale = useTransform(virtualIndex, (v) => Math.max(0.58, 1 - Math.abs(index - v) * 0.11));
  const rotate = useTransform(virtualIndex, (v) => (index - v) * 4);
  const y = useTransform(virtualIndex, (v) => Math.abs(index - v) * 6);
  const opacity = useTransform(virtualIndex, (v) => {
    const a = Math.abs(index - v);
    return a > 3.3 ? 0 : Math.max(0, 1 - a * 0.11);
  });
  const zIndex = useTransform(virtualIndex, (v) => Math.round(20 - Math.abs(index - v) * 2));
  const isCenter = index === active;

  return (
    <motion.button
      type="button"
      aria-label={isCenter ? `Play ${track.title}` : `Show ${track.title}`}
      onClick={() => {
        if (dragging.current) return;
        if (isCenter) onPlay(track);
        else onSelect(index);
      }}
      className="absolute left-1/2 top-2 h-[168px] w-[168px] -ml-[84px] overflow-hidden rounded-[22px] shadow-big ring-1 ring-black/10 dark:ring-white/15 will-change-transform"
      style={{ x, scale, rotate, y, opacity, zIndex }}
    >
      <TrackArt track={track} lg={isCenter} className="h-full w-full" />
    </motion.button>
  );
}

/** Smooth-scrolling fanned cover-flow stack. Drag, flick, or wheel to browse; tap centre card to play. */
export function CoverFlow({ tracks, fallbackArt, seed, onPlay }: { tracks: Track[]; fallbackArt?: string; seed: string; onPlay: (t: Track) => void }) {
  const items = tracks.slice(0, 24);
  const maxIdx = Math.max(0, items.length - 1);
  const initial = Math.min(2, maxIdx);
  const [active, setActive] = useState(initial);
  const virtualIndex = useMotionValue(initial);
  const dragging = useRef(false);
  const wheelAccum = useRef(0);

  const clampedActive = Math.min(active, maxIdx);

  useEffect(() => {
    const ctrl = animate(virtualIndex, clampedActive, { type: "spring", stiffness: 320, damping: 32, mass: 0.8 });
    return () => ctrl.stop();
  }, [clampedActive, virtualIndex]);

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
        virtualIndex.set(Math.max(0, Math.min(maxIdx, clampedActive - info.offset.x / STEP)));
      }}
      onPanEnd={(_, info) => {
        const projected = clampedActive - (info.offset.x + info.velocity.x * 0.14) / STEP;
        const next = Math.max(0, Math.min(maxIdx, Math.round(projected)));
        setActive(next);
        if (next === clampedActive) {
          animate(virtualIndex, next, { type: "spring", stiffness: 320, damping: 32, mass: 0.8 });
        }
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
          setActive((v) => Math.max(0, Math.min(maxIdx, v + step)));
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          setActive((v) => Math.min(maxIdx, v + 1));
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          setActive((v) => Math.max(0, v - 1));
        }
      }}
    >
      {items.map((t, i) => {
        if (Math.abs(i - clampedActive) > 5) return null;
        return (
          <CoverCard
            key={t.id}
            track={t}
            index={i}
            virtualIndex={virtualIndex}
            active={clampedActive}
            dragging={dragging}
            onSelect={setActive}
            onPlay={onPlay}
          />
        );
      })}
    </motion.div>
  );
}
