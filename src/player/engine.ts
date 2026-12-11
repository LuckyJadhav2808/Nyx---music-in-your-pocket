"use client";
import { toast } from "sonner";
import { Deck, YT_STATE } from "./deck";
import { usePlayer, useProgress, currentTrack, type PlayerState } from "@/store/player";
import { useLibrary } from "@/store/library";
import { currentSettings, useSettings } from "@/store/settings";
import { api } from "@/lib/api";
import { getDB, kvGet, kvSet } from "@/lib/idb";
import { isIOS, shuffled, uid } from "@/lib/util";
import { notify } from "@/lib/notify";
import type { Candidate, QTrack, RepeatMode, Track } from "@/lib/types";

const S = () => usePlayer.getState();
const set = (p: Partial<PlayerState>) => usePlayer.setState(p);
const toQ = (t: Track): QTrack => ({ ...t, qid: uid() });

interface Preload {
  deck: number;
  index: number;
  qid: string;
  videoId: string;
}

class PlayerEngine {
  private decks: Deck[] = [];
  private active = 0;
  private host?: HTMLElement;
  private token = 0;
  private candIdx = 0;
  private timeoutAttempts = 0;
  private failChain = 0;
  private watchdog?: ReturnType<typeof setTimeout>;
  private hardTimer?: ReturnType<typeof setTimeout>;
  private stallTimer?: ReturnType<typeof setTimeout>;
  private poll?: ReturnType<typeof setInterval>;
  private unlocked = false;
  private counted = false;
  private rateApplied = false;
  private loadedFor: string | null = null;
  private wantAutoplay = true;
  private preload: Preload | null = null;
  private preloading = false;
  private preloadFailedFor: string | null = null;
  private fading = false;
  private fadeRaf?: number;
  private fadeTo?: ReturnType<typeof setTimeout>;
  private fadeWait: (() => void) | null = null;
  private fadeWaitTimer?: ReturnType<typeof setTimeout>;
  private sleeping = false;
  private recovering = false;
  private lastSession = 0;
  private iOS = false;
  private lastQueueSig = "";
  private userPaused = false;
  private hiddenAt = 0;

  get isIOS() {
    return this.iOS;
  }
  get isUnlocked() {
    return this.unlocked;
  }

  /* ---------- lifecycle ---------- */
  init() {
    if (this.host || typeof window === "undefined") return;
    this.iOS = isIOS();
    const host = document.createElement("div");
    host.id = "nyx-yt-host";
    host.setAttribute("aria-hidden", "true");
    host.style.cssText = "position:fixed;bottom:0;left:0;width:200px;height:200px;opacity:0.01;pointer-events:none;overflow:hidden;z-index:-1";
    document.body.appendChild(host);
    this.host = host;
    const h = {
      onState: (d: Deck, s: number) => this.onState(d, s),
      onError: (d: Deck, c: number) => this.onError(d, c),
      onBlocked: () => this.onBlocked(),
      onInitFail: () => this.onInitFail(),
    };
    this.decks = [new Deck(0, host, h), new Deck(1, host, h)];
    set({ engineState: "loading" });
    void Promise.all(this.decks.map((d) => d.init())).then(() => {
      if (this.decks[0].player && S().engineState !== "unavailable") set({ engineState: "ready" });
    });
    const unlock = () => {
      this.unlocked = true;
    };
    document.addEventListener("pointerdown", unlock, { capture: true, once: true });
    document.addEventListener("keydown", unlock, { capture: true, once: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.hiddenAt = Date.now();
      } else {
        this.resync();
      }
    });
    window.addEventListener("pagehide", () => void this.persistSession(true));
    this.poll = setInterval(() => this.tick(), 250);
    window.__aura = {
      engine: this,
      usePlayer,
      useProgress,
      useLibrary,
      playTrack: (t: Track, ctx?: Track[]) => this.playTrack(t, ctx),
    };
  }

  retry() {
    this.host?.remove();
    this.host = undefined;
    this.decks = [];
    this.active = 0;
    set({ error: null, status: "idle" });
    this.init();
    const i = S().index;
    if (i >= 0) void this.startTrack(i, { autoplay: true });
  }

  private onInitFail() {
    this.clearTimers();
    set({ engineState: "unavailable", status: "error", error: "Player unavailable" });
  }

  private onBlocked() {
    this.clearTimers();
    set({ blocked: true, status: "paused" });
  }

  /* ---------- helpers ---------- */
  private masterVol() {
    const s = S();
    return s.muted ? 0 : s.volume;
  }
  private deck() {
    return this.decks[this.active];
  }
  private idle() {
    return this.decks[1 - this.active];
  }
  candidateList(t: Track) {
    const ids = [t.videoId, ...(t.candidates ?? []).map((c) => c.videoId)].filter(Boolean) as string[];
    return Array.from(new Set(ids)).slice(0, 5);
  }
  private nextIdx(auto = true) {
    const { queue, index, repeat } = S();
    if (repeat === "one" && auto) return index;
    const ni = index + 1;
    if (ni >= queue.length) return repeat === "all" && queue.length > 0 ? 0 : -1;
    return ni;
  }
  private patchTrack(id: string, patch: Partial<Track>) {
    const up = (q: QTrack[]) => q.map((t) => (t.id === id ? { ...t, ...patch } : t));
    const s = S();
    set({ queue: up(s.queue), origQueue: s.origQueue ? up(s.origQueue) : null });
  }
  private clearTimers() {
    clearTimeout(this.watchdog);
    clearTimeout(this.stallTimer);
    clearTimeout(this.hardTimer);
  }
  private ramp(d: Deck, from: number, to: number, ms: number) {
    return new Promise<void>((resolve) => {
      if (this.iOS || ms <= 0) return resolve();
      const t0 = performance.now();
      const id = setInterval(() => {
        const p = Math.min(1, (performance.now() - t0) / ms);
        d.setVolume(from + (to - from) * p);
        if (p >= 1) {
          clearInterval(id);
          resolve();
        }
      }, 30);
    });
  }

  private async resolve(track: Track): Promise<string | undefined> {
    if (track.videoId) return track.videoId;
    const lib = useLibrary.getState();
    const cached = lib.getMatch(track.title, track.artist);
    if (cached) {
      this.patchTrack(track.id, { videoId: cached.videoId, candidates: cached.candidates });
      lib.setMatch(track, cached.candidates, cached.videoId, cached.manual);
      return cached.videoId;
    }
    try {
      const r = await api<{ candidates: Candidate[] }>("/api/match", { title: track.title, artist: track.artist, duration: track.duration });
      if (r.candidates?.length) {
        const vid = r.candidates[0].videoId;
        lib.setMatch(track, r.candidates, vid);
        this.patchTrack(track.id, { videoId: vid, candidates: r.candidates });
        return vid;
      }
    } catch {
      /* fall through */
    }
    return undefined;
  }

  /* ---------- core loading with watchdog ---------- */
  async startTrack(index: number, o: { autoplay?: boolean; startAt?: number; user?: boolean } = {}) {
    const { autoplay = true, startAt = 0, user = false } = o;
    const track = S().queue[index];
    if (!track) return;
    const token = ++this.token;
    const wasPlaying = S().status === "playing";
    this.logLeave();
    this.cancelFade();
    this.clearTimers();
    this.candIdx = 0;
    this.timeoutAttempts = 0;
    this.rateApplied = false;
    this.counted = false;
    this.wantAutoplay = autoplay;
    this.recovering = false;
    set({ index, status: "loading", error: null });
    useProgress.setState({ position: startAt, duration: track.duration ?? 0, buffered: 0 });
    this.hardTimer = setTimeout(() => this.onHardTimeout(token), 20000);

    if (user && wasPlaying && currentSettings().fadeOnSkip && !this.iOS) {
      await this.ramp(this.deck(), this.masterVol(), 0, 160);
      if (token !== this.token) return;
    }

    const pre = this.preload;
    if (pre && pre.index === index && pre.qid === track.qid && autoplay && this.decks[pre.deck]?.ready) {
      const old = this.deck();
      old.stop();
      this.active = pre.deck;
      this.preload = null;
      const d = this.deck();
      d.setVolume(this.masterVol());
      d.play();
      this.loadedFor = track.qid;
      this.watchdog = setTimeout(() => this.onWatchdog(token), 8000);
      return;
    }
    this.dropPreload();
    const vid = await this.resolve(track);
    if (token !== this.token) return;
    if (!vid) return this.skipUnavailable(track, "no match", token);
    this.loadVideo(vid, startAt, autoplay, token, track);
  }

  private loadVideo(videoId: string, start: number, autoplay: boolean, token: number, track: Track) {
    if (token !== this.token) return;
    const d = this.deck();
    clearTimeout(this.watchdog);
    this.watchdog = setTimeout(() => this.onWatchdog(token), 8000);
    d.setVolume(this.masterVol());
    this.loadedFor = (track as QTrack).qid;
    this.rateApplied = false;
    if (autoplay) d.load(videoId, start);
    else d.cue(videoId, start);
  }

  private onWatchdog(token: number) {
    if (token !== this.token) return;
    const st = S().status;
    if (st !== "loading") return;
    if (!this.unlocked && !this.counted) {
      set({ blocked: true, status: "paused" });
      return;
    }
    this.timeoutAttempts++;
    this.advanceCandidate("timeout", token, this.timeoutAttempts >= 2);
  }

  private onHardTimeout(token: number) {
    if (token !== this.token) return;
    const st = S().status;
    if (st === "loading" || st === "stalled" || st === "recovering" || st === "buffering") {
      if (!this.unlocked) {
        set({ blocked: true, status: "paused" });
        return;
      }
      const t = currentTrack(S());
      if (t) this.skipUnavailable(t, "hard timeout", token);
      else set({ status: "error", error: "Couldn't start playback." });
    }
  }

  private advanceCandidate(reason: string, token: number, forceSkip = false) {
    if (token !== this.token) return;
    const t = currentTrack(S());
    if (!t) return;
    clearTimeout(this.watchdog);
    clearTimeout(this.stallTimer);
    const list = this.candidateList(t);
    if (!forceSkip && this.candIdx + 1 < list.length) {
      this.candIdx++;
      set({ status: "loading" });
      this.loadVideo(list[this.candIdx], 0, true, token, t);
      return;
    }
    this.skipUnavailable(t, reason, token);
  }

  private skipUnavailable(t: Track, reason: string, token: number) {
    if (token !== this.token) return;
    void reason;
    this.clearTimers();
    set({ unavailable: { ...S().unavailable, [t.id]: true } });
    this.failChain++;
    const ni = this.nextIdx(false);
    if (this.failChain >= 4 || ni < 0 || ni === S().index) {
      set({ status: "error", error: "This one isn't playable right now. Try another version." });
      toast.error(`“${t.title}” can't be played here`, { id: "skip", description: "Pick another version from the track menu." });
      this.failChain = 0;
      return;
    }
    toast(`Skipped “${t.title}” — unavailable here`, { id: "skip", duration: 3000 });
    void this.startTrack(ni, { autoplay: true });
  }

  /* ---------- YT events ---------- */
  private onState(deck: Deck, s: number) {
    const isActive = deck.index === this.active;
    if (!isActive) {
      if (s === YT_STATE.PLAYING && this.fadeWait) this.fadeWait();
      return;
    }
    const st = S().status;
    switch (s) {
      case YT_STATE.PLAYING: {
        this.clearTimers();
        this.failChain = 0;
        this.recovering = false;
        const t = currentTrack(S());
        if (st !== "playing") set({ status: "playing", error: null, blocked: false });
        if (!this.rateApplied) {
          this.rateApplied = true;
          deck.setRate(S().speed);
          const cfg = currentSettings();
          if (cfg.dataSaver) deck.setQuality("small");
          else if (cfg.quality !== "auto") deck.setQuality(cfg.quality);
        }
        if (!this.fading) deck.setVolume(this.masterVol());
        if (!this.counted && t) {
          this.counted = true;
          useLibrary.getState().recordPlay(t);
        }
        break;
      }
      case YT_STATE.BUFFERING: {
        clearTimeout(this.watchdog);
        if (st === "playing") set({ status: "buffering" });
        else if (st === "loading") set({ status: "buffering" });
        clearTimeout(this.stallTimer);
        const token = this.token;
        this.stallTimer = setTimeout(() => this.onStall(token), 6000);
        break;
      }
      case YT_STATE.PAUSED: {
        clearTimeout(this.stallTimer);
        if (document.hidden && !this.userPaused && (st === "playing" || st === "buffering") && !this.fading && Date.now() - this.hiddenAt < 5000) {
          deck.play();
          setTimeout(() => {
            if (document.hidden && !this.userPaused && S().status === "playing") this.deck()?.play();
          }, 350);
          break;
        }
        if ((st === "playing" || st === "buffering") && !this.fading) set({ status: "paused" });
        break;
      }
      case YT_STATE.CUED: {
        if (st === "loading" && !this.wantAutoplay) {
          this.clearTimers();
          set({ status: "paused" });
        }
        break;
      }
      case YT_STATE.ENDED:
        this.onEnded();
        break;
    }
  }

  private onStall(token: number) {
    if (token !== this.token) return;
    const st = S().status;
    if (st !== "buffering" && st !== "stalled" && st !== "recovering") return;
    if (!this.recovering) {
      this.recovering = true;
      set({ status: "recovering" });
      const d = this.deck();
      d.seek(d.time());
      d.play();
      this.stallTimer = setTimeout(() => this.onStall(token), 6000);
      return;
    }
    this.advanceCandidate("stall", token);
  }

  private onError(deck: Deck, code: number) {
    void code;
    if (deck.index !== this.active) {
      if (this.fading) this.abortFade();
      const q = S().queue[this.preload?.index ?? -1];
      this.preloadFailedFor = q?.qid ?? null;
      this.preload = null;
      return;
    }
    this.advanceCandidate(`error ${code}`, this.token);
  }

  private onEnded() {
    const t = currentTrack(S());
    if (!t || this.fading) return;
    useLibrary.getState().recordComplete(t);
    this.counted = false;
    if (S().sleepEnd) return void this.sleepNow();
    if (S().repeat === "one") {
      this.deck().seek(0);
      this.deck().play();
      return;
    }
    void this.next(true);
  }

  private logLeave() {
    const t = currentTrack(S());
    if (!t || !this.counted) return;
    const pos = useProgress.getState().position;
    const dur = useProgress.getState().duration;
    if (pos < 25 && dur > 60) useLibrary.getState().recordSkip(t);
  }

  /* ---------- tick / preload / crossfade ---------- */
  private tick() {
    const d = this.deck();
    if (!d || !d.ready) return;
    const s = S();
    if (s.sleepAt && Date.now() >= s.sleepAt && !this.sleeping) void this.sleepNow();
    if (s.status === "idle" || s.status === "error") return;
    const pos = d.time();
    const dur = d.duration() || currentTrack(s)?.duration || 0;
    const prev = useProgress.getState();
    const buf = d.buffered();
    if (Math.abs(prev.position - pos) > 0.05 || prev.duration !== dur || Math.abs(prev.buffered - buf) > 0.01) {
      useProgress.setState({ position: pos, duration: dur, buffered: buf });
    }
    if (s.status === "playing" && dur > 0) {
      const remaining = dur - pos;
      const cfg = currentSettings();
      if (remaining <= Math.max(12, cfg.crossfadeSec + 8)) void this.maybePreload();
      if (!this.fading && this.preload) this.maybeFade(remaining);
      if (Date.now() - this.lastSession > 5000) void this.persistSession();
    }
  }

  private async maybePreload() {
    if (this.preload || this.preloading || this.fading) return;
    if (currentSettings().dataSaver || S().repeat === "one") return;
    const ni = this.nextIdx();
    const s = S();
    if (ni < 0 || ni === s.index) return;
    const next = s.queue[ni];
    if (!next || this.preloadFailedFor === next.qid) return;
    this.preloading = true;
    const token = this.token;
    const vid = await this.resolve(next);
    this.preloading = false;
    if (token !== this.token || this.preload) return;
    if (!vid) {
      this.preloadFailedFor = next.qid;
      return;
    }
    const idle = this.idle();
    idle.setVolume(0);
    idle.cue(vid);
    this.preload = { deck: idle.index, index: ni, qid: next.qid, videoId: vid };
  }

  private fadeSecFor(cur: Track, next: Track) {
    const c = currentSettings();
    if (!c.crossfadeOn || this.iOS || c.crossfadeSec <= 0 || S().repeat === "one") return 0;
    if (c.gaplessAlbum && cur.album && cur.album === next.album) return 0;
    return c.crossfadeSec;
  }

  private maybeFade(remaining: number) {
    const pre = this.preload;
    const s = S();
    const cur = currentTrack(s);
    const next = pre ? s.queue[pre.index] : undefined;
    if (!pre || !cur || !next || next.qid !== pre.qid) return;
    const xf = this.fadeSecFor(cur, next);
    if (xf <= 0 || remaining > xf) return;
    this.startFade(xf, pre);
  }

  private startFade(xf: number, pre: Preload) {
    this.fading = true;
    set({ fading: true });
    const idle = this.decks[pre.deck];
    const old = this.deck();
    idle.setVolume(0);
    idle.play();
    this.fadeWait = () => {
      this.fadeWait = null;
      clearTimeout(this.fadeWaitTimer);
      this.runRamp(old, idle, xf, pre);
    };
    this.fadeWaitTimer = setTimeout(() => {
      this.fadeWait = null;
      this.abortFade(); // next track failed to preload → plain transition
    }, 3500);
  }

  private runRamp(old: Deck, idle: Deck, xf: number, pre: Preload) {
    const t0 = performance.now();
    const vol = this.masterVol();
    let last = 0;
    const step = () => {
      if (!this.fading) return;
      const now = performance.now();
      const p = Math.min(1, (now - t0) / (xf * 1000));
      if (now - last >= 40 || p >= 1) {
        last = now;
        old.setVolume(vol * Math.cos((p * Math.PI) / 2));
        idle.setVolume(vol * Math.sin((p * Math.PI) / 2));
      }
      if (p >= 1) return this.finishFade(old, idle, pre);
      if (document.hidden) this.fadeTo = setTimeout(step, 80);
      else this.fadeRaf = requestAnimationFrame(step);
    };
    step();
  }

  private finishFade(old: Deck, idle: Deck, pre: Preload) {
    const prevTrack = currentTrack(S());
    old.stop();
    this.active = idle.index;
    this.preload = null;
    this.fading = false;
    this.clearTimers();
    if (prevTrack) useLibrary.getState().recordComplete(prevTrack);
    const next = S().queue[pre.index];
    idle.setVolume(this.masterVol());
    idle.setRate(S().speed);
    this.loadedFor = next?.qid ?? null;
    this.rateApplied = true;
    this.candIdx = 0;
    this.failChain = 0;
    this.counted = !!next;
    set({ index: pre.index, fading: false, status: "playing" });
    if (next) useLibrary.getState().recordPlay(next);
  }

  private abortFade() {
    clearTimeout(this.fadeWaitTimer);
    this.fadeWait = null;
    if (this.fadeRaf) cancelAnimationFrame(this.fadeRaf);
    clearTimeout(this.fadeTo);
    if (this.fading) {
      this.idle().stop();
      this.deck().setVolume(this.masterVol());
    }
    const q = S().queue[this.preload?.index ?? -1];
    if (q) this.preloadFailedFor = q.qid;
    this.preload = null;
    this.fading = false;
    set({ fading: false });
  }

  /** Cancel an in-flight crossfade cleanly (seek / manual skip). */
  private cancelFade() {
    if (!this.fading) return;
    clearTimeout(this.fadeWaitTimer);
    this.fadeWait = null;
    if (this.fadeRaf) cancelAnimationFrame(this.fadeRaf);
    clearTimeout(this.fadeTo);
    this.idle().stop();
    this.deck().setVolume(this.masterVol());
    this.preload = null;
    this.fading = false;
    set({ fading: false });
  }

  private dropPreload() {
    if (this.preload && !this.fading) this.decks[this.preload.deck]?.stop();
    if (!this.fading) this.preload = null;
    this.preloadFailedFor = null;
  }

  /* ---------- transport ---------- */
  async next(auto = false) {
    const ni = this.nextIdx(auto);
    if (ni < 0) {
      if (auto && currentSettings().autoplaySimilar) return void this.autoSimilar();
      if (auto) set({ status: "paused" });
      return;
    }
    if (ni === S().index && auto) {
      this.deck().seek(0);
      this.deck().play();
      return;
    }
    await this.startTrack(ni, { autoplay: true, user: !auto });
  }

  async prev() {
    const { index } = S();
    if (useProgress.getState().position > 3 || index <= 0) return this.seek(0);
    await this.startTrack(index - 1, { autoplay: true, user: true });
  }

  async pause() {
    this.userPaused = true;
    const d = this.deck();
    if (!d) return;
    clearTimeout(this.stallTimer);
    if (currentSettings().fadeOnSkip && !this.iOS && S().status === "playing") {
      set({ status: "paused" });
      await this.ramp(d, this.masterVol(), 0, 220);
      d.pause();
      d.setVolume(this.masterVol());
    } else {
      d.pause();
      set({ status: "paused" });
    }
  }

  resume() {
    const t = currentTrack(S());
    if (!t) return;
    this.userPaused = false;
    this.unlocked = true;
    set({ blocked: false });
    const d = this.deck();
    if (S().engineState === "unavailable") return this.retry();
    if (this.loadedFor !== (t as QTrack).qid || S().status === "idle" || S().status === "error") {
      void this.startTrack(S().index, { autoplay: true, startAt: useProgress.getState().position });
      return;
    }
    if (currentSettings().fadeOnSkip && !this.iOS) {
      d.setVolume(0);
      d.play();
      void this.ramp(d, 0, this.masterVol(), 220);
    } else d.play();
    set({ status: S().status === "paused" ? "buffering" : S().status });
  }

  toggle() {
    const s = S().status;
    if (s === "playing" || s === "buffering" || s === "loading") void this.pause();
    else this.resume();
  }

  seek(sec: number) {
    this.cancelFade();
    const d = this.deck();
    const dur = useProgress.getState().duration || Infinity;
    const to = Math.max(0, Math.min(sec, dur - 0.2));
    d.seek(to);
    useProgress.setState({ position: to });
  }

  setVolume(v: number) {
    set({ volume: v, muted: false });
    if (!this.fading) this.deck()?.setVolume(v);
  }
  toggleMute() {
    set({ muted: !S().muted });
    if (!this.fading) this.deck()?.setVolume(this.masterVol());
  }
  setSpeed(r: number) {
    set({ speed: r });
    this.deck()?.setRate(r);
  }
  setRepeat(r?: RepeatMode) {
    const order: RepeatMode[] = ["off", "all", "one"];
    set({ repeat: r ?? order[(order.indexOf(S().repeat) + 1) % 3] });
    this.dropPreload();
  }

  /* ---------- queue ---------- */
  playQueue(tracks: Track[], startIndex = 0, opts: { shuffle?: boolean } = {}) {
    if (!tracks.length) return;
    this.unlocked = true;
    const q = tracks.map(toQ);
    const doShuffle = opts.shuffle ?? S().shuffle;
    if (doShuffle) {
      const pick = opts.shuffle ? Math.floor(Math.random() * q.length) : startIndex;
      const rest = shuffled(q.filter((_, i) => i !== pick));
      set({ queue: [q[pick], ...rest], origQueue: q, shuffle: true });
      void this.startTrack(0, { user: true });
    } else {
      set({ queue: q, origQueue: null, shuffle: false });
      void this.startTrack(startIndex, { user: true });
    }
    this.failChain = 0;
    this.dropPreload();
    if (q.length === 1 && currentSettings().autoplaySimilar) {
      void this.prefetchQueueFromTrack(q[0]);
    }
  }

  private async prefetchQueueFromTrack(seed: QTrack) {
    if (!seed.videoId) return;
    try {
      const r = await api<{ tracks: Track[] }>("/api/related", { videoId: seed.videoId, title: `${seed.artist} ${seed.title}` });
      const s = S();
      if (s.queue.length !== 1 || s.queue[0]?.qid !== seed.qid) return;
      const fresh = r.tracks.filter((x) => x.id !== seed.id).slice(0, 15).map(toQ);
      if (fresh.length) set({ queue: [s.queue[0], ...fresh] });
    } catch {
      /* ignore background prefetch failures */
    }
  }

  playTrack(track: Track, context?: Track[]) {
    const idx = context ? context.findIndex((t) => t.id === track.id) : -1;
    if (context && idx >= 0) this.playQueue(context, idx);
    else this.playQueue([track], 0);
  }

  playIndex(i: number) {
    void this.startTrack(i, { user: true });
  }

  addNext(t: Track) {
    const s = S();
    if (!s.queue.length) return this.playQueue([t]);
    const q = toQ(t);
    const queue = s.queue.slice();
    queue.splice(s.index + 1, 0, q);
    set({ queue, origQueue: s.origQueue ? [...s.origQueue, q] : null });
    this.dropPreload();
    toast.success("Playing next", { description: t.title });
  }
  addToEnd(t: Track) {
    const s = S();
    if (!s.queue.length) return this.playQueue([t]);
    const q = toQ(t);
    set({ queue: [...s.queue, q], origQueue: s.origQueue ? [...s.origQueue, q] : null });
    this.dropPreload();
    toast.success("Added to queue", { description: t.title });
  }
  addManyToEnd(ts: Track[]) {
    const s = S();
    if (!s.queue.length) return this.playQueue(ts);
    const qs = ts.map(toQ);
    set({ queue: [...s.queue, ...qs], origQueue: s.origQueue ? [...s.origQueue, ...qs] : null });
    toast.success(`Added ${ts.length} to queue`);
  }
  removeFromQueue(qid: string) {
    const s = S();
    const i = s.queue.findIndex((t) => t.qid === qid);
    if (i < 0) return;
    const queue = s.queue.filter((t) => t.qid !== qid);
    const origQueue = s.origQueue ? s.origQueue.filter((t) => t.qid !== qid) : null;
    if (i === s.index) {
      set({ queue, origQueue, index: Math.min(i, queue.length - 1) });
      if (queue.length) void this.startTrack(Math.min(i, queue.length - 1), { autoplay: s.status === "playing" });
      else this.stopAll();
    } else set({ queue, origQueue, index: i < s.index ? s.index - 1 : s.index });
    this.dropPreload();
  }
  setUpcoming(up: QTrack[]) {
    const s = S();
    set({ queue: [...s.queue.slice(0, s.index + 1), ...up] });
    this.dropPreload();
  }
  clearUpcoming() {
    const s = S();
    set({ queue: s.queue.slice(0, s.index + 1), origQueue: null });
    this.dropPreload();
  }
  private stopAll() {
    this.token++;
    this.clearTimers();
    this.decks.forEach((d) => d.stop());
    this.loadedFor = null;
    set({ status: "idle", index: -1, queue: [], origQueue: null });
    useProgress.setState({ position: 0, duration: 0, buffered: 0 });
  }
  toggleShuffle() {
    const s = S();
    const cur = currentTrack(s);
    if (!s.shuffle) {
      if (!cur) return set({ shuffle: true });
      const rest = shuffled(s.queue.filter((t) => t.qid !== cur.qid));
      set({ shuffle: true, origQueue: s.queue, queue: [cur, ...rest], index: 0 });
    } else {
      const orig = s.origQueue ?? s.queue;
      const present = new Set(s.queue.map((t) => t.qid));
      const restored = orig.filter((t) => present.has(t.qid));
      const known = new Set(restored.map((t) => t.qid));
      const merged = [...restored, ...s.queue.filter((t) => !known.has(t.qid))];
      set({ shuffle: false, origQueue: null, queue: merged, index: Math.max(0, merged.findIndex((t) => t.qid === cur?.qid)) });
    }
    this.dropPreload();
  }

  private async autoSimilar() {
    const t = currentTrack(S());
    if (!t?.videoId) return void set({ status: "paused" });
    try {
      const r = await api<{ tracks: Track[] }>("/api/related", { videoId: t.videoId });
      const have = new Set(S().queue.map((x) => x.id));
      const fresh = r.tracks.filter((x) => !have.has(x.id)).slice(0, 15);
      if (!fresh.length) return void set({ status: "paused" });
      const start = S().queue.length;
      const qs = fresh.map(toQ);
      set({ queue: [...S().queue, ...qs] });
      toast("Queue ended — playing similar tracks", { id: "similar" });
      void this.startTrack(start, { autoplay: true });
    } catch {
      set({ status: "paused" });
    }
  }

  /* ---------- match override ---------- */
  pickVersion(track: Track, cand: Candidate, all: Candidate[]) {
    const rest = all.filter((c) => c.videoId !== cand.videoId);
    const list = [cand, ...rest].slice(0, 5);
    useLibrary.getState().setMatch(track, list, cand.videoId, true);
    this.patchTrack(track.id, { videoId: cand.videoId, candidates: list });
    const un = { ...S().unavailable };
    delete un[track.id];
    set({ unavailable: un });
    const cur = currentTrack(S());
    if (cur && cur.id === track.id) void this.startTrack(S().index, { autoplay: true, startAt: useProgress.getState().position });
    toast.success("Switched version — remembered for next time");
  }

  /* ---------- sleep timer ---------- */
  setSleep(m: number | "end" | null) {
    if (m === null) set({ sleepAt: null, sleepEnd: false });
    else if (m === "end") set({ sleepAt: null, sleepEnd: true });
    else set({ sleepAt: Date.now() + m * 60000, sleepEnd: false });
  }
  private async sleepNow() {
    if (this.sleeping) return;
    this.sleeping = true;
    set({ sleepAt: null, sleepEnd: false });
    const d = this.deck();
    await this.ramp(d, this.masterVol(), 0, 4000);
    d.pause();
    d.setVolume(this.masterVol());
    set({ status: "paused" });
    this.sleeping = false;
    toast("Sleep timer ended. Good night 🌙");
    notify("Nyx", "Sleep timer ended. Good night.");
  }

  /* ---------- resync / session ---------- */
  private resync() {
    const d = this.deck();
    if (!d?.ready) return;
    const s = d.state();
    const st = S().status;
    if (s === YT_STATE.PLAYING && st !== "playing") set({ status: "playing" });
    else if (s === YT_STATE.PAUSED && (st === "playing" || st === "buffering")) set({ status: "paused" });
    this.tick();
  }

  async persistSession(force = false) {
    const s = S();
    if (!s.queue.length) return;
    this.lastSession = Date.now();
    const sig = s.queue.map((t) => t.qid).join(",");
    if (sig !== this.lastQueueSig || force) {
      this.lastQueueSig = sig;
      const db = getDB();
      if (db) {
        try {
          await db.queue.clear();
          await db.queue.bulkAdd(s.queue.map((t, pos) => ({ ...t, pos })));
        } catch {
          /* ignore */
        }
      }
    }
    await kvSet("session", {
      index: s.index,
      position: useProgress.getState().position,
      repeat: s.repeat,
      shuffle: s.shuffle,
      speed: s.speed,
      volume: s.volume,
      origIds: s.origQueue?.map((t) => t.qid) ?? null,
    });
  }

  async restoreSession() {
    const meta = await kvGet<{ index: number; position: number; repeat: RepeatMode; shuffle: boolean; speed: number; volume: number; origIds: string[] | null }>("session");
    const db = getDB();
    if (!meta || !db) return;
    try {
      const rows = (await db.queue.orderBy("pos").toArray()) as Array<QTrack & { pos?: number }>;
      if (!rows.length) return;
      const queue = rows.map((r) => {
        const { pos, ...t } = r;
        void pos;
        return t as QTrack;
      });
      const origQueue = meta.origIds ? meta.origIds.map((id) => queue.find((q) => q.qid === id)).filter(Boolean) as QTrack[] : null;
      set({ queue, origQueue, repeat: meta.repeat, shuffle: meta.shuffle, speed: meta.speed ?? 1, volume: meta.volume ?? 100 });
      const idx = Math.min(Math.max(0, meta.index), queue.length - 1);
      this.lastQueueSig = queue.map((t) => t.qid).join(",");
      await this.startTrack(idx, { autoplay: false, startAt: meta.position || 0 });
    } catch {
      /* ignore corrupt session */
    }
  }

  applyDefaultSpeed() {
    const sp = useSettings.getState().defaultSpeed;
    if (S().queue.length === 0) set({ speed: sp });
  }
}

export const engine = new PlayerEngine();
