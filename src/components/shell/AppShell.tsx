"use client";
import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { usePlayer } from "@/store/player";
import { engine } from "@/player/engine";
import { PillNav, Sidebar, TopBar } from "./Nav";
import { MiniPlayer } from "./MiniPlayer";
import { ActionSheet, AskDialog } from "@/components/ui/Sheets";
import { QueueList } from "@/components/player/QueueList";
import { IosInstallSheet, Onboarding } from "@/components/Onboarding";

const NowPlaying = dynamic(() => import("@/components/player/NowPlaying").then((m) => m.NowPlaying), { ssr: false });
const CommandPalette = dynamic(() => import("@/components/player/CommandPalette").then((m) => m.CommandPalette), { ssr: false });

function TapBanner() {
  const blocked = usePlayer((s) => s.blocked);
  if (!blocked) return null;
  return (
    <button onClick={() => engine.resume()} className="press fixed left-1/2 top-[calc(env(safe-area-inset-top)+70px)] z-[70] -translate-x-1/2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accentfg shadow-big">
      Tap once to enable playback
    </button>
  );
}

function PlayerUnavailable() {
  const st = usePlayer((s) => s.engineState);
  if (st !== "unavailable") return null;
  return (
    <div role="alert" className="fixed inset-x-4 top-[calc(env(safe-area-inset-top)+70px)] z-[70] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-surface p-4 shadow-big ring-1 ring-line">
      <span className="text-sm font-medium">The player couldn&apos;t load. Check your connection.</span>
      <button onClick={() => engine.retry()} className="press h-10 shrink-0 rounded-full bg-accent px-5 text-sm font-semibold text-accentfg">Retry</button>
    </div>
  );
}

function QueuePanel() {
  const has = usePlayer((s) => s.queue.length > 0);
  return (
    <aside className="glass fixed inset-y-3 right-3 z-40 hidden w-[330px] flex-col rounded-[30px] p-5 shadow-soft ring-1 ring-line xl:flex" aria-label="Queue">
      <h2 className="mb-3 text-lg font-extrabold">Queue</h2>
      <div className="min-h-0 flex-1 overflow-y-auto pb-24">{has ? <QueueList compact /> : <QueueList />}</div>
    </aside>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-accentfg">
        Skip to content
      </a>
      <Sidebar />
      <QueuePanel />
      <div className="lg:pl-[264px] xl:pr-[346px]">
        <TopBar />
        <main id="main" className="mx-auto w-full max-w-4xl px-5 pb-[230px] lg:px-8 lg:pb-36">
          {children}
        </main>
      </div>
      <MiniPlayer />
      <PillNav />
      <NowPlaying />
      <CommandPalette />
      <TapBanner />
      <PlayerUnavailable />
      <ActionSheet />
      <AskDialog />
      <IosInstallSheet />
      <Onboarding />
    </div>
  );
}
