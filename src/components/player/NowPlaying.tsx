"use client";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { toast } from "sonner";
import { AlertTriangle, ChevronDown, Gauge, Heart, ListMusic, Moon, Pause, Play, Repeat, Repeat1, RotateCcw, RotateCw, Shuffle, SkipBack, SkipForward, Volume2, VolumeX, Wand2 } from "lucide-react";
import { currentTrack, usePlayer, useProgress } from "@/store/player";
import { useUI } from "@/store/ui";
import { useLibrary } from "@/store/library";
import { engine } from "@/player/engine";
import { usePalette } from "@/lib/palette";
import { openVersionPicker } from "@/lib/menus";
import { cn, haptic } from "@/lib/util";
import { TrackArt } from "@/components/ui/Art";
import { SeekBar } from "./SeekBar";
import { QueueList } from "./QueueList";
import { Lyrics } from "./Lyrics";
import { useSettings } from "@/store/settings";

const TABS = [["player", "Player"], ["lyrics", "Lyrics"], ["queue", "Queue"]] as const;

function Marquee({ text, className }: { text: string; className?: string }) {
  const long = text.length > 26;
  return (
    <div className={cn("overflow-hidden", className)}>
      <span className={cn("inline-block whitespace-nowrap", long && "marquee")} style={long ? ({ ["--mq" as string]: `-${Math.min(60, (text.length - 24) * 2.2)}%` } as React.CSSProperties) : undefined}>
        {text}
      </span>
    </div>
  );
}

export function NowPlaying() {
  const open = useUI((s) => s.nowPlayingOpen);
  const close = useUI((s) => s.closeNowPlaying);
  const tab = useUI((s) => s.tab);
  const setUI = useUI((s) => s.set);
  const openSheet = useUI((s) => s.openSheet);
  const track = usePlayer(currentTrack);
  const status = usePlayer((s) => s.status);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const speed = usePlayer((s) => s.speed);
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const sleep = usePlayer((s) => s.sleepAt !== null || s.sleepEnd);
  const unavailable = usePlayer((s) => (currentTrack(s) ? !!s.unavailable[currentTrack(s)!.id] : false));
  const error = usePlayer((s) => s.error);
  const liked = useLibrary((s) => (track ? !!s.likes[track.id] : false));
  const pal = usePalette(track);
  const controls = useDragControls();
  const reduce = useSettings((s) => s.reduceMotion) === "on";
  const playing = status === "playing" || status === "buffering" || status === "loading";
  const busy = status === "loading" || status === "buffering" || status === "recovering";

  const speedMenu = () =>
    openSheet({ title: "Playback speed", actions: [0.75, 0.9, 1, 1.1, 1.25, 1.5, 2].map((s) => ({ label: `${s}×${s === speed ? "  ✓" : ""}`, run: () => { engine.setSpeed(s); useSettings.getState().set({ defaultSpeed: s }); } })) });
  const sleepMenu = () =>
    openSheet({
      title: "Sleep timer",
      subtitle: "Music fades out gently",
      actions: [
        ...[5, 15, 30, 45, 60].map((m) => ({ label: `${m} minutes`, run: () => { engine.setSleep(m); toast(`Sleeping in ${m} min 🌙`); } })),
        { label: "End of this track", run: () => { engine.setSleep("end"); toast("Will stop after this track 🌙"); } },
        ...(sleep ? [{ label: "Turn off timer", danger: true, run: () => engine.setSleep(null) }] : []),
      ],
    });

  return (
    <AnimatePresence>
      {open && track && (
        <motion.div
          key="np"
          role="dialog"
          aria-label="Now playing"
          className="fixed inset-0 z-[60] overflow-hidden bg-bg"
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 40 }}
          transition={{ duration: reduce ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
          drag="y"
          dragControls={controls}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.7 }}
          onDragEnd={(_, i) => (i.offset.y > 130 || i.velocity.y > 800) && close()}
        >
          <AnimatePresence initial={false}>
            <motion.div
              key={pal?.primary ?? "none"}
              className="pointer-events-none absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.9 }}
              style={{ background: pal ? `radial-gradient(75% 48% at 50% 18%, ${pal.primary}8c, transparent 72%), radial-gradient(65% 42% at 90% 82%, ${pal.secondary}55, transparent 70%), radial-gradient(60% 40% at 5% 70%, ${pal.primary}33, transparent 70%)` : undefined }}
            />
          </AnimatePresence>

          <div className="relative mx-auto flex h-full max-w-xl flex-col px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
            <div className="touch-none" onPointerDown={(e) => controls.start(e)}>
              <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-ink/20" />
              <div className="flex items-center justify-between">
                <button aria-label="Close" onClick={close} className="press grid h-11 w-11 place-items-center rounded-full bg-surface/80 shadow-soft"><ChevronDown size={22} /></button>
                <div role="tablist" className="glass flex rounded-full p-1 ring-1 ring-line">
                  {TABS.map(([k, l]) => (
                    <button key={k} role="tab" aria-selected={tab === k} onClick={() => setUI({ tab: k })} className={cn("relative h-9 rounded-full px-4 text-[13px] font-bold", tab === k ? "text-accentfg" : "text-muted")}>
                      {tab === k && <motion.span layoutId="np-tab" className="absolute inset-0 rounded-full bg-accent" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                      <span className="relative">{l}</span>
                    </button>
                  ))}
                </div>
                <button aria-label={liked ? "Unlike" : "Like"} aria-pressed={liked} onClick={() => { haptic(10); useLibrary.getState().toggleLike(track); }} className="press grid h-11 w-11 place-items-center rounded-full bg-surface/80 shadow-soft">
                  <motion.span key={String(liked)} initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 14 }}>
                    <Heart size={20} className={liked ? "fill-rose-500 text-rose-500" : ""} />
                  </motion.span>
                </button>
              </div>
            </div>

            {tab === "player" && (
              <div className="flex min-h-0 flex-1 flex-col justify-between overflow-y-auto pt-5">
                <div className="mx-auto w-[min(72vw,340px,38dvh)] shrink-0 touch-none" onPointerDown={(e) => controls.start(e)}>
                  <motion.div className="aspect-square overflow-hidden rounded-[34px] will-change-transform" style={{ boxShadow: `0 26px 54px -20px ${pal?.primary ?? "#2a2e86"}aa` }} animate={{ scale: playing ? 1 : 0.94 }} transition={{ duration: 0.2, ease: "easeOut" }}>
                    <TrackArt track={track} lg className="h-full w-full" eager />
                  </motion.div>
                </div>

                <div className="mt-5">
                  <p className="eyebrow">{busy ? (status === "loading" ? "Finding your song…" : status === "recovering" ? "Reconnecting…" : "Buffering…") : "Now playing"}</p>
                  <Marquee text={track.title} className="mt-1 text-[27px] font-extrabold leading-tight tracking-tight" />
                  <Marquee text={track.artist} className="text-[17px] font-semibold text-muted" />
                </div>

                {(unavailable || status === "error") && (
                  <div className="mt-3 flex items-center gap-3 rounded-2xl bg-amber-500/12 p-3 text-sm" role="alert">
                    <AlertTriangle size={18} className="shrink-0 text-amber-600" />
                    <span className="flex-1">{error ?? "This version isn't playable here."}</span>
                    <button onClick={() => void openVersionPicker(track)} className="press shrink-0 rounded-full bg-accent px-3.5 py-2 text-xs font-bold text-accentfg">Pick another version</button>
                  </div>
                )}

                <div className="mt-4"><SeekBar /></div>

                <div className="mt-2 flex items-center justify-between">
                  <button aria-label="Shuffle" aria-pressed={shuffle} onClick={() => { haptic(8); engine.toggleShuffle(); }} className={cn("press relative grid h-12 w-12 place-items-center rounded-full", shuffle ? "bg-accent/15 text-accenttext" : "text-muted")}>
                    <Shuffle size={21} />{shuffle && <i className="absolute bottom-1.5 h-1 w-1 rounded-full bg-accent" />}
                  </button>
                  <button aria-label="Previous" onClick={() => { haptic(8); void engine.prev(); }} className="press grid h-14 w-14 place-items-center rounded-full"><SkipBack size={28} fill="currentColor" /></button>
                  <button aria-label={playing ? "Pause" : "Play"} onClick={() => { haptic(14); engine.toggle(); }} className="press grid h-[76px] w-[76px] place-items-center rounded-full bg-accent text-accentfg shadow-big">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span key={playing ? "p" : "q"} initial={{ scale: 0.4, rotate: -40, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ type: "spring", stiffness: 600, damping: 26 }}>
                        {playing ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" className="ml-1" />}
                      </motion.span>
                    </AnimatePresence>
                  </button>
                  <button aria-label="Next" onClick={() => { haptic(8); void engine.next(); }} className="press grid h-14 w-14 place-items-center rounded-full"><SkipForward size={28} fill="currentColor" /></button>
                  <button aria-label={`Repeat ${repeat}`} aria-pressed={repeat !== "off"} onClick={() => { haptic(8); engine.setRepeat(); }} className={cn("press relative grid h-12 w-12 place-items-center rounded-full", repeat !== "off" ? "bg-accent/15 text-accenttext" : "text-muted")}>
                    {repeat === "one" ? <Repeat1 size={21} /> : <Repeat size={21} />}{repeat !== "off" && <i className="absolute bottom-1.5 h-1 w-1 rounded-full bg-accent" />}
                  </button>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <button aria-label="Back 10 seconds" onClick={() => engine.seek(useProgress.getState().position - 10)} className="press grid h-11 w-11 place-items-center rounded-full bg-surface/80 shadow-soft"><RotateCcw size={18} /></button>
                  <button onClick={speedMenu} className="press flex h-11 items-center gap-1.5 rounded-full bg-surface/80 px-4 text-[13px] font-bold shadow-soft"><Gauge size={15} /> {speed}×</button>
                  <button onClick={sleepMenu} aria-pressed={sleep} className={cn("press flex h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold shadow-soft", sleep ? "bg-accent text-accentfg" : "bg-surface/80")}><Moon size={15} /> Sleep</button>
                  <button onClick={() => setUI({ tab: "queue" })} aria-label="Queue" className="press grid h-11 w-11 place-items-center rounded-full bg-surface/80 shadow-soft"><ListMusic size={18} /></button>
                  <button aria-label="Forward 10 seconds" onClick={() => engine.seek(useProgress.getState().position + 10)} className="press grid h-11 w-11 place-items-center rounded-full bg-surface/80 shadow-soft"><RotateCw size={18} /></button>
                </div>

                <div className="mt-3 flex items-center justify-between gap-3">
                  <button onClick={() => void openVersionPicker(track)} className="press flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted"><Wand2 size={14} /> Wrong song? Pick another version</button>
                  <div className="hidden items-center gap-2 md:flex">
                    <button aria-label={muted ? "Unmute" : "Mute"} onClick={() => engine.toggleMute()} className="press grid h-9 w-9 place-items-center text-muted">{muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
                    <input aria-label="Volume" type="range" min={0} max={100} value={muted ? 0 : volume} onChange={(e) => engine.setVolume(Number(e.target.value))} className="nyx-range w-28" style={{ ["--p" as string]: `${muted ? 0 : volume}%`, ["--b" as string]: `${muted ? 0 : volume}%` }} />
                  </div>
                </div>
              </div>
            )}

            {tab === "lyrics" && (
              <div className="mt-4 min-h-0 flex-1 overflow-y-auto" style={{ maskImage: "linear-gradient(to bottom, transparent, #000 8%, #000 92%, transparent)" }}>
                <Lyrics track={track} />
              </div>
            )}
            {tab === "queue" && <div className="mt-4 min-h-0 flex-1 overflow-y-auto pb-6"><QueueList /></div>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
