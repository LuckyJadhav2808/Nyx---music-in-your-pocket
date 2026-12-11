"use client";
/* Minimal YouTube IFrame API typings + a Deck wrapper (one YT.Player). */

export interface YTPlayer {
  loadVideoById(o: { videoId: string; startSeconds?: number }): void;
  cueVideoById(o: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(s: number, allowSeekAhead: boolean): void;
  setVolume(v: number): void;
  getVolume(): number;
  setPlaybackRate(r: number): void;
  setPlaybackQuality?(q: string): void;
  getCurrentTime(): number;
  getDuration(): number;
  getVideoLoadedFraction(): number;
  getPlayerState(): number;
  destroy(): void;
}

declare global {
  interface Window {
    YT?: { Player: new (el: HTMLElement, opts: unknown) => YTPlayer };
    onYouTubeIframeAPIReady?: () => void;
    __aura?: Record<string, unknown>;
  }
}

function loadOnce(timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve();
    const prev = window.onYouTubeIframeAPIReady;
    let done = false;
    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        reject(new Error("yt-timeout"));
      }
    }, timeoutMs);
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve();
      }
    };
    if (!document.querySelector('script[data-yt-api]')) {
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      s.dataset.ytApi = "1";
      s.onerror = () => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          reject(new Error("yt-script-error"));
        }
      };
      document.head.appendChild(s);
    }
  });
}

let loader: Promise<void> | null = null;
/** Load iframe_api with a 10s timeout and one automatic retry. */
export function loadYT(): Promise<void> {
  if (!loader) {
    loader = loadOnce(10000)
      .catch(() => {
        document.querySelector("script[data-yt-api]")?.remove();
        return loadOnce(10000);
      })
      .catch((e) => {
        loader = null;
        throw e;
      });
  }
  return loader;
}

export const YT_STATE = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } as const;

export interface DeckHandlers {
  onState: (deck: Deck, state: number) => void;
  onError: (deck: Deck, code: number) => void;
  onBlocked: (deck: Deck) => void;
  onInitFail: () => void;
}

export class Deck {
  player: YTPlayer | null = null;
  ready = false;
  videoId: string | null = null;
  private pending: Array<() => void> = [];

  constructor(
    public index: number,
    private host: HTMLElement,
    private h: DeckHandlers,
  ) {}

  async init() {
    try {
      await loadYT();
    } catch {
      this.h.onInitFail();
      return;
    }
    const target = document.createElement("div");
    this.host.appendChild(target);
     
    this.player = new (window.YT as any).Player(target, {
      width: "1",
      height: "1",
      playerVars: {
        origin: location.origin,
        enablejsapi: 1,
        playsinline: 1,
        controls: 0,
        disablekb: 1,
        fs: 0,
        rel: 0,
        iv_load_policy: 3,
        modestbranding: 1,
      },
      events: {
        onReady: () => {
          this.ready = true;
          const q = this.pending;
          this.pending = [];
          q.forEach((fn) => fn());
        },
        onStateChange: (e: { data: number }) => this.h.onState(this, e.data),
        onError: (e: { data: number }) => this.h.onError(this, e.data),
        onAutoplayBlocked: () => this.h.onBlocked(this),
      },
    });
  }

  private run(fn: () => void) {
    if (this.ready && this.player) {
      try {
        fn();
      } catch {
        /* player may be mid-teardown */
      }
    } else this.pending.push(fn);
  }

  load(videoId: string, start = 0) {
    this.videoId = videoId;
    this.run(() => this.player!.loadVideoById({ videoId, startSeconds: start }));
  }
  cue(videoId: string, start = 0) {
    this.videoId = videoId;
    this.run(() => this.player!.cueVideoById({ videoId, startSeconds: start }));
  }
  play() {
    this.run(() => this.player!.playVideo());
  }
  pause() {
    this.run(() => this.player!.pauseVideo());
  }
  stop() {
    this.run(() => this.player!.stopVideo());
  }
  seek(s: number) {
    this.run(() => this.player!.seekTo(s, true));
  }
  setVolume(v: number) {
    this.run(() => this.player!.setVolume(Math.max(0, Math.min(100, v))));
  }
  setRate(r: number) {
    this.run(() => this.player!.setPlaybackRate(r));
  }
  setQuality(q: string) {
    this.run(() => this.player!.setPlaybackQuality?.(q));
  }
  time() {
    try {
      return this.ready ? this.player!.getCurrentTime() || 0 : 0;
    } catch {
      return 0;
    }
  }
  duration() {
    try {
      return this.ready ? this.player!.getDuration() || 0 : 0;
    } catch {
      return 0;
    }
  }
  buffered() {
    try {
      return this.ready ? this.player!.getVideoLoadedFraction() || 0 : 0;
    } catch {
      return 0;
    }
  }
  state() {
    try {
      return this.ready ? this.player!.getPlayerState() : -1;
    } catch {
      return -1;
    }
  }
}
