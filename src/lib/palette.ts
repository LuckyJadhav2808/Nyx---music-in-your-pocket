"use client";
import { useEffect, useState } from "react";
import { safe } from "./idb";
import { hash, rgbToHex, trackArt } from "./util";
import type { Track } from "./types";

export interface Palette {
  primary: string;
  secondary: string;
}

const mem = new Map<string, Palette>();

function hslToHex(h: number, s: number, l: number) {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

export function fallbackPalette(seed: string): Palette {
  const h = hash(seed) % 360;
  return { primary: hslToHex(h, 48, 40), secondary: hslToHex((h + 45) % 360, 55, 58) };
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function extract(url: string): Promise<Palette | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      clearTimeout(timer);
      try {
        const c = document.createElement("canvas");
        c.width = c.height = 32;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        // centre square crop
        const s = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 32, 32);
        const d = ctx.getImageData(0, 0, 32, 32).data;
        const buckets = new Map<string, { w: number; r: number; g: number; b: number; h: number }>();
        for (let i = 0; i < d.length; i += 4) {
          const [h, sat, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
          if (l < 0.12 || l > 0.92) continue;
          const key = `${Math.round(h / 24)}`;
          const w = 0.15 + sat * sat * 1.5;
          const e = buckets.get(key) ?? { w: 0, r: 0, g: 0, b: 0, h };
          e.w += w; e.r += d[i] * w; e.g += d[i + 1] * w; e.b += d[i + 2] * w;
          buckets.set(key, e);
        }
        const list = [...buckets.values()].sort((a, b) => b.w - a.w);
        if (!list.length) return resolve(null);
        const col = (e: (typeof list)[number]) => rgbToHex(e.r / e.w, e.g / e.w, e.b / e.w);
        const first = list[0];
        const second = list.find((e) => Math.min(Math.abs(e.h - first.h), 360 - Math.abs(e.h - first.h)) > 35) ?? list[1] ?? first;
        resolve({ primary: col(first), secondary: col(second) });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

export async function getPalette(t: Pick<Track, "id" | "videoId" | "art">): Promise<Palette> {
  const key = t.videoId ?? t.id;
  const hit = mem.get(key);
  if (hit) return hit;
  const stored = await safe((db) => db.palettes.get(key), undefined);
  if (stored) {
    const p = { primary: stored.primary, secondary: stored.secondary };
    mem.set(key, p);
    return p;
  }
  const url = trackArt(t);
  const p = (url ? await extract(url) : null) ?? fallbackPalette(key);
  mem.set(key, p);
  void safe(async (db) => void (await db.palettes.put({ key, ...p, at: Date.now() })), undefined);
  return p;
}

export function usePalette(t: Pick<Track, "id" | "videoId" | "art"> | undefined): Palette | null {
  const key = t ? (t.videoId ?? t.id) : "";
  const [p, setP] = useState<Palette | null>(() => (key ? (mem.get(key) ?? null) : null));
  useEffect(() => {
    if (!t) return;
    let live = true;
    const cached = mem.get(key);
    if (cached) queueMicrotask(() => live && setP(cached));
    void getPalette(t).then((r) => live && setP(r));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return t ? p : null;
}
