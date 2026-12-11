"use client";
import { memo, useRef } from "react";
import { motion, type PanInfo } from "motion/react";
import { toast } from "sonner";
import { AlertCircle, Check, Heart, MoreHorizontal } from "lucide-react";
import { TrackArt } from "./Art";
import { Equalizer } from "./Equalizer";
import { currentTrack, usePlayer } from "@/store/player";
import { useLibrary } from "@/store/library";
import { engine } from "@/player/engine";
import { openTrackMenu, openVersionPicker } from "@/lib/menus";
import { useLongPress } from "@/lib/hooks";
import { cn, fmtTime, haptic } from "@/lib/util";
import type { SheetAction } from "@/store/ui";
import type { Track } from "@/lib/types";

interface Props {
  track: Track;
  context?: Track[];
  index?: number;
  onRemove?: () => void;
  removeLabel?: string;
  extra?: SheetAction[];
  selectMode?: boolean;
  selected?: boolean;
  onSelect?: () => void;
}

export const TrackRow = memo(function TrackRow({ track, context, index, onRemove, removeLabel, extra, selectMode, selected, onSelect }: Props) {
  const active = usePlayer((s) => currentTrack(s)?.id === track.id);
  const playing = usePlayer((s) => s.status === "playing" || s.status === "buffering");
  const unavailable = usePlayer((s) => !!s.unavailable[track.id]);
  const liked = useLibrary((s) => !!s.likes[track.id]);
  const dragged = useRef(false);
  const lp = useLongPress(() => !selectMode && openTrackMenu(track, { context, onRemove, removeLabel, extra }));

  const onClick = () => {
    if (dragged.current || lp.wasLong()) return;
    if (selectMode) return onSelect?.();
    if (active) engine.toggle();
    else engine.playTrack(track, context);
  };
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (selectMode) return;
    setTimeout(() => (dragged.current = false), 50);
    if (info.offset.x > 90) {
      haptic(14);
      const l = useLibrary.getState().toggleLike(track);
      toast(l ? "Added to liked songs" : "Removed from liked songs", { duration: 1800 });
    } else if (info.offset.x < -90) {
      haptic(14);
      engine.addNext(track);
    }
  };

  return (
    <motion.div
      drag={selectMode ? false : "x"}
      dragSnapToOrigin
      dragElastic={0.3}
      dragConstraints={{ left: 0, right: 0 }}
      onDragStart={() => (dragged.current = true)}
      onDragEnd={onDragEnd}
      className={cn("cv-auto group relative flex items-center gap-3 rounded-2xl px-2 py-1.5 select-none", active ? "bg-accent/10" : "hover:bg-surface2/70")}
      {...lp.bind}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onClick()}
      aria-label={`${track.title} by ${track.artist}`}
    >
      {selectMode && (
        <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border-2", selected ? "border-accent bg-accent text-accentfg" : "border-line")}>
          {selected && <Check size={14} />}
        </span>
      )}
      {index !== undefined && !selectMode && <span className="w-5 shrink-0 text-center text-xs font-semibold text-muted tabular-nums">{index + 1}</span>}
      <div className="relative shrink-0">
        <TrackArt track={track} className="h-12 w-12 rounded-xl shadow-soft" />
        {active && (
          <div className="absolute inset-0 grid place-items-center rounded-xl bg-black/45 text-white">
            <Equalizer playing={playing} />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-[15px] font-semibold leading-tight", active && "text-accenttext")}>{track.title}</p>
        {unavailable ? (
          <button
            className="mt-0.5 flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400"
            onClick={(e) => {
              e.stopPropagation();
              void openVersionPicker(track);
            }}
          >
            <AlertCircle size={12} /> Unavailable · Pick another version
          </button>
        ) : (
          <p className="truncate text-[13px] text-muted">{track.artist}</p>
        )}
      </div>
      {track.duration ? <span className="hidden text-xs text-muted tabular-nums sm:block">{fmtTime(track.duration)}</span> : null}
      {!selectMode && (
        <>
          <button
            aria-label={liked ? "Unlike" : "Like"}
            aria-pressed={liked}
            className="press grid h-11 w-9 shrink-0 place-items-center text-muted"
            onClick={(e) => {
              e.stopPropagation();
              haptic(8);
              useLibrary.getState().toggleLike(track);
            }}
          >
            <Heart size={18} className={liked ? "fill-rose-500 text-rose-500" : ""} />
          </button>
          <button
            aria-label="More"
            className="press grid h-11 w-9 shrink-0 place-items-center text-muted"
            onClick={(e) => {
              e.stopPropagation();
              openTrackMenu(track, { context, onRemove, removeLabel, extra });
            }}
          >
            <MoreHorizontal size={18} />
          </button>
        </>
      )}
    </motion.div>
  );
});
