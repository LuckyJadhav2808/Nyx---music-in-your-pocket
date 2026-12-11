"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { currentTrack, usePlayer, useProgress } from "@/store/player";
import { useSettings } from "@/store/settings";
import { useUI } from "@/store/ui";
import { useLibrary } from "@/store/library";
import { engine } from "@/player/engine";
import { usePalette } from "@/lib/palette";
import { resolveDark } from "@/lib/theme";
import { ensureContrast, trackArt } from "@/lib/util";

/* Theme, blur, motion, dynamic accent, meta theme-color */
export function ThemeBridge() {
  const theme = useSettings((s) => s.theme);
  const accentMode = useSettings((s) => s.accentMode);
  const blur = useSettings((s) => s.blur);
  const reduce = useSettings((s) => s.reduceMotion);
  const track = usePlayer(currentTrack);
  const npOpen = useUI((s) => s.nowPlayingOpen);
  const pal = usePalette(track);

  useEffect(() => {
    const r = document.documentElement;
    const apply = () => r.classList.toggle("dark", resolveDark(theme));
    apply();
    const mq = matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);

  useEffect(() => {
    const r = document.documentElement;
    r.dataset.blur = blur;
    if (reduce === "on") r.dataset.motion = "reduce";
    else delete r.dataset.motion;
  }, [blur, reduce]);

  useEffect(() => {
    const r = document.documentElement;
    const dark = resolveDark(theme);
    const bg = dark ? "#151729" : "#ffffff";
    if (accentMode === "dynamic" && pal) {
      r.style.setProperty("--accent", ensureContrast(pal.primary, "#ffffff", 4.6));
      r.style.setProperty("--accent-text", ensureContrast(pal.primary, bg, 4.6));
    } else {
      r.style.removeProperty("--accent");
      r.style.removeProperty("--accent-text");
    }
    if (pal) {
      r.style.setProperty("--halo-a", pal.primary);
      r.style.setProperty("--halo-b", pal.secondary);
    }
    let meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.appendChild(meta);
    }
    meta.content = npOpen && pal ? ensureContrast(pal.primary, "#ffffff", 3) : dark ? "#090a12" : "#f4f4f8";
  }, [accentMode, pal, theme, npOpen]);
  return null;
}

/* Online/offline + install prompt capture */
export function EnvBridge() {
  useEffect(() => {
    const set = useUI.getState().set;
    const on = () => set({ online: navigator.onLine });
    on();
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    const bip = (e: Event) => {
      e.preventDefault();
      set({ installEvent: e });
    };
    window.addEventListener("beforeinstallprompt", bip);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
      window.removeEventListener("beforeinstallprompt", bip);
    };
  }, []);
  return null;
}

/* Service worker: production only, never on localhost or ?nosw=1 */
export function SWRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const skip = new URLSearchParams(location.search).get("nosw") === "1" || ["localhost", "127.0.0.1"].includes(location.hostname) || process.env.NODE_ENV !== "production";
    if (skip) {
      void navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister()));
      return;
    }
    let reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloading) return;
      reloading = true;
      location.reload();
    });
    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          nw?.addEventListener("statechange", () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) {
              toast("A new version of Nyx is ready", { duration: Infinity, action: { label: "Reload", onClick: () => nw.postMessage("SKIP_WAITING") } });
            }
          });
        });
      })
      .catch(() => undefined);
  }, []);
  return null;
}

/* Silent WAV keepalive + Media Session */
function silentWav() {
  const rate = 8000, n = rate;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  w(36, "data"); v.setUint32(40, n, true);
  new Uint8Array(buf, 44).fill(128);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

export function MediaBridge() {
  const track = usePlayer(currentTrack);
  const status = usePlayer((s) => s.status);
  const audio = useRef<HTMLAudioElement | null>(null);
  const qid = (track as { qid?: string } | undefined)?.qid;

  useEffect(() => {
    if (!track || !("mediaSession" in navigator)) return;
    const art = [{ src: trackArt(track, true) ?? "", sizes: "1280x720", type: "image/jpeg" }, { src: trackArt(track) ?? "", sizes: "320x180", type: "image/jpeg" }].filter((a) => a.src);
    navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.artist, album: track.album ?? "Nyx", artwork: art });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qid]);

  useEffect(() => {
    const playing = status === "playing" || status === "buffering";
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = playing ? "playing" : "paused";
    const a = audio.current;
    if (a && engine.isUnlocked) {
      if (playing) void a.play().catch(() => undefined);
      else a.pause();
    }
  }, [status]);

  useEffect(() => {
    const a = new Audio(silentWav());
    a.loop = true;
    a.volume = 0.01;
    a.setAttribute("playsinline", "");
    audio.current = a;
    const first = () => {
      const s = usePlayer.getState().status;
      if (s === "playing" || s === "buffering") void a.play().catch(() => undefined);
    };
    document.addEventListener("pointerdown", first, { once: true });
    if (!("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    const set = (n: MediaSessionAction, f: MediaSessionActionHandler) => {
      try {
        ms.setActionHandler(n, f);
      } catch {
        /* unsupported */
      }
    };
    set("play", () => engine.resume());
    set("pause", () => void engine.pause());
    set("previoustrack", () => void engine.prev());
    set("nexttrack", () => void engine.next());
    set("seekto", (d) => d.seekTime != null && engine.seek(d.seekTime));
    set("seekbackward", (d) => engine.seek(useProgress.getState().position - (d.seekOffset ?? 10)));
    set("seekforward", (d) => engine.seek(useProgress.getState().position + (d.seekOffset ?? 10)));
    const iv = setInterval(() => {
      const { duration, position } = useProgress.getState();
      if (duration > 0 && isFinite(duration)) {
        try {
          ms.setPositionState({ duration, position: Math.min(position, duration), playbackRate: usePlayer.getState().speed });
        } catch {
          /* ignore */
        }
      }
    }, 1000);
    return () => {
      clearInterval(iv);
      a.pause();
    };
  }, []);
  return null;
}

/* Keyboard shortcuts */
export function ShortcutsBridge() {
  const router = useRouter();
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        useUI.getState().setPalette(!useUI.getState().paletteOpen);
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      const p = usePlayer.getState();
      const t = currentTrack(p);
      switch (e.key) {
        case " ":
          e.preventDefault();
          if (t) engine.toggle();
          break;
        case "ArrowRight":
          e.shiftKey ? void engine.next() : engine.seek(useProgress.getState().position + 5);
          break;
        case "ArrowLeft":
          e.shiftKey ? void engine.prev() : engine.seek(useProgress.getState().position - 5);
          break;
        case "ArrowUp":
          e.preventDefault();
          engine.setVolume(Math.min(100, p.volume + 5));
          break;
        case "ArrowDown":
          e.preventDefault();
          engine.setVolume(Math.max(0, p.volume - 5));
          break;
        case "m": case "M": engine.toggleMute(); break;
        case "n": case "N": void engine.next(); break;
        case "p": case "P": void engine.prev(); break;
        case "s": case "S": engine.toggleShuffle(); break;
        case "r": case "R": engine.setRepeat(); break;
        case "l": case "L":
          if (t) toast(useLibrary.getState().toggleLike(t) ? "Added to liked songs" : "Removed from liked songs", { duration: 1500 });
          break;
        case "/":
          e.preventDefault();
          router.push("/search");
          setTimeout(() => document.getElementById("search-input")?.focus(), 120);
          break;
        case "Escape":
          useUI.getState().closeNowPlaying();
          break;
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [router]);
  return null;
}
