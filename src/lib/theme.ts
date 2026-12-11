"use client";
import { flushSync } from "react-dom";
import { useSettings, type Settings } from "@/store/settings";

export function resolveDark(theme: Settings["theme"]) {
  return theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
}

/** Switch theme with a circular ripple reveal (View Transitions API), fading fallback. */
export function setThemeAnimated(next: Settings["theme"], origin?: { x: number; y: number }) {
  const apply = () => {
    document.documentElement.classList.toggle("dark", resolveDark(next));
    useSettings.getState().set({ theme: next });
  };
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce";
  if (!doc.startViewTransition || reduce) return apply();
  const x = origin?.x ?? window.innerWidth - 40;
  const y = origin?.y ?? 40;
  document.documentElement.style.setProperty("--vx", `${x}px`);
  document.documentElement.style.setProperty("--vy", `${y}px`);
  doc.startViewTransition(() => flushSync(apply));
}
