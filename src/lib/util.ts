import type { Track } from "./types";

export const cn = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

export function fmtTime(s: number) {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

export function fmtTotal(sec: number) {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} hr ${m % 60} min`;
}

export function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function gradientFor(seed: string) {
  const h = hash(seed) % 360;
  return `linear-gradient(135deg, hsl(${h} 42% 42%), hsl(${(h + 48) % 360} 48% 24%))`;
}

export function trackArt(t: Pick<Track, "videoId" | "art"> | undefined, lg = false) {
  if (!t) return undefined;
  if (t.videoId) return `https://i.ytimg.com/vi/${t.videoId}/${lg ? "maxresdefault" : "mqdefault"}.jpg`;
  return t.art;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function normKey(title: string, artist: string) {
  return `${artist}|${title}`
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export const isIOS = () =>
  typeof navigator !== "undefined" &&
  (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1));

let hapticsOn = true;
export const setHaptics = (v: boolean) => {
  hapticsOn = v;
};
export const haptic = (ms = 10) => {
  try {
    if (hapticsOn) navigator.vibrate?.(ms);
  } catch {
    /* ignore */
  }
};

export function shuffled<T>(arr: T[]) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function timeAgo(ts: number) {
  const d = (Date.now() - ts) / 1000;
  if (d < 90) return "just now";
  if (d < 3600) return `${Math.round(d / 60)}m ago`;
  if (d < 86400) return `${Math.round(d / 3600)}h ago`;
  return `${Math.round(d / 86400)}d ago`;
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

export function luminance(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
/** Darken (or lighten) `hex` until it reaches `ratio` contrast against `against`. */
export function ensureContrast(hex: string, against: string, ratio = 4.5) {
  let [r, g, b] = hexToRgb(hex);
  const darkBg = luminance(against) < 0.4;
  for (let i = 0; i < 30 && contrast(rgbToHex(r, g, b), against) < ratio; i++) {
    const k = darkBg ? 1.08 : 0.92;
    r = darkBg ? Math.min(255, r * k + 6) : r * k;
    g = darkBg ? Math.min(255, g * k + 6) : g * k;
    b = darkBg ? Math.min(255, b * k + 6) : b * k;
  }
  return rgbToHex(r, g, b);
}
