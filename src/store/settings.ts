"use client";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { kvSet } from "@/lib/idb";

export interface Settings {
  theme: "light" | "dark" | "system";
  accentMode: "fixed" | "dynamic";
  blur: "off" | "low" | "medium" | "high";
  reduceMotion: "system" | "on" | "off";
  crossfadeOn: boolean;
  crossfadeSec: number;
  fadeOnSkip: boolean;
  gaplessAlbum: boolean;
  defaultSpeed: number;
  autoplaySimilar: boolean;
  quality: "auto" | "small" | "medium" | "large" | "hd720";
  dataSaver: boolean;
  notifications: boolean;
  haptics: boolean;
  region: string;
  onboarded: boolean;
  lastBackup: number;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "light",
  accentMode: "fixed",
  blur: "medium",
  reduceMotion: "system",
  crossfadeOn: true,
  crossfadeSec: 4,
  fadeOnSkip: true,
  gaplessAlbum: true,
  defaultSpeed: 1,
  autoplaySimilar: true,
  quality: "auto",
  dataSaver: false,
  notifications: false,
  haptics: true,
  region: "US",
  onboarded: false,
  lastBackup: 0,
};

interface SettingsStore extends Settings {
  hydrated: boolean;
  set: (patch: Partial<Settings>) => void;
  reset: () => void;
}

export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      hydrated: false,
      set: (patch) => set(patch),
      reset: () => set({ ...DEFAULT_SETTINGS }),
    }),
    {
      name: "nyx-settings",
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (s) => {
        const { hydrated, set, reset, ...rest } = s;
        void hydrated; void set; void reset;
        return rest;
      },
      onRehydrateStorage: () => () => {
        useSettings.setState({ hydrated: true });
      },
    },
  ),
);

export function currentSettings(): Settings {
  const { hydrated, set, reset, ...rest } = useSettings.getState();
  void hydrated; void set; void reset;
  return rest;
}

// mirror to IndexedDB (settings table) for backup/export
if (typeof window !== "undefined") {
  let t: ReturnType<typeof setTimeout> | undefined;
  useSettings.subscribe(() => {
    clearTimeout(t);
    t = setTimeout(() => void kvSet("prefs", currentSettings()), 500);
  });
}
