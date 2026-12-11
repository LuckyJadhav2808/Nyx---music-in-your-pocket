"use client";
import { create } from "zustand";

export type SheetAction = {
  label: string;
  icon?: string;
  danger?: boolean;
  run: () => void | Promise<void>;
};

export interface SheetSpec {
  title: string;
  subtitle?: string;
  actions: SheetAction[];
}

export interface AskSpec {
  title: string;
  initial?: string;
  placeholder?: string;
  confirm?: string;
  onSubmit: (value: string) => void;
}

interface UIState {
  nowPlayingOpen: boolean;
  paletteOpen: boolean;
  sheet: SheetSpec | null;
  ask: AskSpec | null;
  online: boolean;
  installEvent: unknown;
  iosInstallOpen: boolean;
  tab: "player" | "lyrics" | "queue";
  openNowPlaying: (tab?: "player" | "lyrics" | "queue") => void;
  closeNowPlaying: () => void;
  setPalette: (v: boolean) => void;
  openSheet: (s: SheetSpec) => void;
  closeSheet: () => void;
  askText: (a: AskSpec) => void;
  closeAsk: () => void;
  set: (p: Partial<UIState>) => void;
}

export const useUI = create<UIState>((set) => ({
  nowPlayingOpen: false,
  paletteOpen: false,
  sheet: null,
  ask: null,
  online: true,
  installEvent: null,
  iosInstallOpen: false,
  tab: "player",
  openNowPlaying: (tab = "player") => set({ nowPlayingOpen: true, tab }),
  closeNowPlaying: () => set({ nowPlayingOpen: false }),
  setPalette: (v) => set({ paletteOpen: v }),
  openSheet: (s) => set({ sheet: s }),
  closeSheet: () => set({ sheet: null }),
  askText: (a) => set({ ask: a }),
  closeAsk: () => set({ ask: null }),
  set: (p) => set(p),
}));
