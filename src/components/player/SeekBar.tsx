"use client";
import { useRef, useState } from "react";
import { useProgress } from "@/store/player";
import { engine } from "@/player/engine";
import { fmtTime } from "@/lib/util";

export function SeekBar({ showTimes = true }: { showTimes?: boolean }) {
  const { position, duration, buffered } = useProgress();
  const [drag, setDrag] = useState<number | null>(null);
  const dragging = useRef(false);
  const pos = drag ?? position;
  const max = duration > 0 ? duration : 1;
  const p = Math.min(100, (pos / max) * 100);
  const b = Math.max(p, Math.min(100, buffered * 100));
  const commit = () => {
    if (dragging.current && drag !== null) engine.seek(drag);
    dragging.current = false;
    setDrag(null);
  };
  return (
    <div>
      <input
        type="range"
        className="nyx-range"
        min={0}
        max={max}
        step={0.25}
        value={Math.min(pos, max)}
        aria-label="Seek"
        aria-valuetext={`${fmtTime(pos)} of ${fmtTime(duration)}`}
        disabled={duration <= 0}
        style={{ ["--p" as string]: `${p}%`, ["--b" as string]: `${b}%` }}
        onChange={(e) => {
          dragging.current = true;
          setDrag(Number(e.target.value));
        }}
        onPointerUp={commit}
        onTouchEnd={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      {showTimes && (
        <div className="mt-1 flex justify-between text-xs font-semibold text-muted tabular-nums">
          <span>{fmtTime(pos)}</span>
          <span>-{fmtTime(Math.max(0, duration - pos))}</span>
        </div>
      )}
    </div>
  );
}
