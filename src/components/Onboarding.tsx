"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Share, SquarePlus } from "lucide-react";
import { useSettings } from "@/store/settings";
import { useUI } from "@/store/ui";
import { EmptyArt } from "@/components/ui/Empty";
import { isIOS } from "@/lib/util";

const SLIDES = [
  { kind: "import" as const, eyebrow: "Welcome to Nyx", title: "Paste a link. Press play.", text: "Spotify or YouTube playlists turn into a playable library in seconds. No login, no keys." },
  { kind: "library" as const, eyebrow: "Yours alone", title: "Everything stays on your device", text: "Playlists, likes and history live in your browser. Back up anytime, with no account needed." },
  { kind: "heart" as const, eyebrow: "One more thing", title: "Take Nyx with you", text: "Install it to your home screen for a full-screen, offline-ready player. Playback needs internet." },
];

export function Onboarding() {
  const hydrated = useSettings((s) => s.hydrated);
  const onboarded = useSettings((s) => s.onboarded);
  const set = useSettings((s) => s.set);
  const installEvent = useUI((s) => s.installEvent) as (Event & { prompt?: () => Promise<void> }) | null;
  const [i, setI] = useState(0);
  const show = hydrated && !onboarded;
  const last = i === SLIDES.length - 1;
  const s = SLIDES[i];
  const done = () => set({ onboarded: true });
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed inset-0 z-[95] flex flex-col overflow-y-auto bg-bg px-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          role="dialog"
          aria-modal="true"
          aria-label="Welcome"
        >
          <div className="flex shrink-0 items-center justify-between">
            <span className="script text-[32px] leading-none text-accent">Nyx</span>
            <button type="button" onClick={done} className="press h-11 px-3 text-sm font-semibold text-muted">Skip</button>
          </div>
          <div className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center py-6 text-center">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={i}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="flex w-full flex-col items-center"
              >
                <div className="grid h-[164px] w-full place-items-center">
                  <div className="scale-115"><EmptyArt kind={s.kind} /></div>
                </div>
                <div className="mt-6 min-h-[156px]">
                  <p className="eyebrow">{s.eyebrow}</p>
                  <h1 className="mt-2 text-[30px] font-extrabold leading-tight tracking-tight">{s.title}</h1>
                  <p className="mt-3 text-[15px] leading-relaxed text-muted">{s.text}</p>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="mx-auto w-full max-w-sm shrink-0 pt-2">
            <div className="mb-5 flex justify-center gap-2">
              {SLIDES.map((_, k) => (
                <button
                  key={k}
                  type="button"
                  aria-label={`Slide ${k + 1}`}
                  onClick={() => setI(k)}
                  className={`h-2 rounded-full transition-[width,background-color] duration-200 ${k === i ? "w-6 bg-accent" : "w-2 bg-line"}`}
                />
              ))}
            </div>
            {last && (installEvent?.prompt || isIOS()) && (
              <button type="button" onClick={() => (installEvent?.prompt ? void installEvent.prompt() : useUI.getState().set({ iosInstallOpen: true }))} className="press mb-3 h-14 w-full rounded-full bg-surface2 text-[15px] font-bold ring-1 ring-line">Install Nyx</button>
            )}
            <button type="button" onClick={() => (last ? done() : setI(i + 1))} className="press h-14 w-full rounded-full bg-accent text-[15px] font-bold text-accentfg shadow-soft">{last ? "Start listening" : "Continue"}</button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function IosInstallSheet() {
  const open = useUI((s) => s.iosInstallOpen);
  const set = useUI((s) => s.set);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[96] flex items-end justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button aria-label="Close" className="absolute inset-0 bg-black/40" onClick={() => set({ iosInstallOpen: false })} />
          <motion.div initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} transition={{ type: "spring", stiffness: 400, damping: 34 }} className="card relative w-full max-w-md !rounded-b-none p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <p className="eyebrow">Add to Home Screen</p>
            <h3 className="mt-1 text-xl font-extrabold">Install Nyx on iPhone or iPad</h3>
            <ol className="mt-4 space-y-3 text-[15px]">
              <li className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-surface2"><Share size={17} /></span> Tap the <b>Share</b> button in Safari</li>
              <li className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-surface2"><SquarePlus size={17} /></span> Choose <b>Add to Home Screen</b></li>
              <li className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-surface2 font-script text-lg">N</span> Open Nyx from your home screen</li>
            </ol>
            <button onClick={() => set({ iosInstallOpen: false })} className="press mt-5 h-12 w-full rounded-full bg-accent font-semibold text-accentfg">Got it</button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
