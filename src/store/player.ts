"use client";
import { create } from "zustand";
import type { PlayerStatus, QTrack, RepeatMode } from "@/lib/types";

export interface PlayerState {
  status: PlayerStatus;
  queue: QTrack[];
  origQueue: QTrack[] | null; // pre-shuffle order
  index: number;
  repeat: RepeatMode;
  shuffle: boolean;
  speed: number;
  volume: number; // 0-100
  muted: boolean;
  error: string | null;
  blocked: boolean; // autoplay blocked, needs a tap
  engineState: "loading" | "ready" | "unavailable";
  unavailable: Record<string, true>;
  sleepAt: number | null;
  sleepEnd: boolean;
  fading: boolean;
}

export const usePlayer = create<PlayerState>(() => ({
  status: "idle",
  queue: [],
  origQueue: null,
  index: -1,
  repeat: "off",
  shuffle: false,
  speed: 1,
  volume: 100,
  muted: false,
  error: null,
  blocked: false,
  engineState: "loading",
  unavailable: {},
  sleepAt: null,
  sleepEnd: false,
  fading: false,
}));

export const currentTrack = (s: PlayerState) => (s.index >= 0 ? s.queue[s.index] : undefined);

/** Tiny store so progress ticks never re-render lists. */
export const useProgress = create<{ position: number; duration: number; buffered: number }>(() => ({
  position: 0,
  duration: 0,
  buffered: 0,
}));
