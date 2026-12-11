"use client";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Pause, Play, RefreshCw, SkipForward } from "lucide-react";
import { currentTrack, usePlayer, useProgress } from "@/store/player";
import { useUI } from "@/store/ui";
import { engine } from "@/player/engine";
import { TrackArt } from "@/components/ui/Art";
import { haptic } from "@/lib/util";

function Line() {
  const pct = useProgress((s) => (s.duration > 0 ? Math.min(100, (s.position / s.duration) * 100) : 0));
  return (
    <div className="absolute inset-x-5 bottom-1 h-[3px] overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function MiniPlayer() {
  const track = usePlayer(currentTrack);
  const status = usePlayer((s) => s.status);
  const engineState = usePlayer((s) => s.engineState);
  const open = useUI((s) => s.openNowPlaying);
  const npOpen = useUI((s) => s.nowPlayingOpen);
  const playing = status === "playing" || status === "buffering" || status === "loading";
  const label =
    engineState === "unavailable" ? "Player unavailable" : status === "loading" ? "Finding your song…" : status === "buffering" ? "Buffering…" : status === "recovering" ? "Reconnecting…" : status === "error" ? "Couldn't play this one" : track?.artist;

  return (
    <AnimatePresence>
      {track && !npOpen && (
        <motion.div
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 34 }}
          className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+82px)] z-40 lg:bottom-4 lg:left-[272px] lg:right-4 xl:right-[360px]"
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0.4, bottom: 0 }}
          onDragEnd={(_, i) => i.offset.y < -40 && open()}
        >
          <div className="glass relative mx-auto flex max-w-3xl items-center gap-3 rounded-[26px] p-2 pb-3 shadow-big ring-1 ring-line">
            <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => open()} aria-label="Open now playing">
              <motion.div layoutId="np-art" className="h-12 w-12 shrink-0 overflow-hidden rounded-[14px] shadow-soft">
                <TrackArt track={track} className="h-full w-full" eager />
              </motion.div>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-bold leading-tight">{track.title}</p>
                <p className="truncate text-[13px] text-muted">{label}</p>
              </div>
            </button>
            {engineState === "unavailable" || status === "error" ? (
              <button onClick={() => (engineState === "unavailable" ? engine.retry() : engine.resume())} className="press flex h-11 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-accentfg">
                {engineState === "unavailable" ? <RefreshCw size={16} /> : <AlertTriangle size={16} />} Retry
              </button>
            ) : (
              <>
                <button
                  aria-label={playing ? "Pause" : "Play"}
                  onClick={() => {
                    haptic(10);
                    engine.toggle();
                  }}
                  className="press grid h-11 w-11 place-items-center rounded-full bg-accent text-accentfg"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span key={playing ? "p" : "q"} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} transition={{ type: "spring", stiffness: 600, damping: 28 }}>
                      {playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-0.5" />}
                    </motion.span>
                  </AnimatePresence>
                </button>
                <button aria-label="Next" onClick={() => void engine.next()} className="press grid h-11 w-11 place-items-center rounded-full text-ink">
                  <SkipForward size={20} fill="currentColor" />
                </button>
              </>
            )}
            <Line />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
