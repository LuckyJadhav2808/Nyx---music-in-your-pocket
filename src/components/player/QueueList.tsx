"use client";
import { Reorder, useDragControls } from "motion/react";
import { toast } from "sonner";
import { GripVertical, ListMusic, Save, Trash2, X } from "lucide-react";
import { currentTrack, usePlayer } from "@/store/player";
import { useLibrary } from "@/store/library";
import { useUI } from "@/store/ui";
import { engine } from "@/player/engine";
import { TrackArt } from "@/components/ui/Art";
import { Equalizer } from "@/components/ui/Equalizer";
import { EmptyState } from "@/components/ui/Empty";
import type { QTrack } from "@/lib/types";

function Item({ t, onPlay }: { t: QTrack; onPlay: () => void }) {
  const controls = useDragControls();
  return (
    <Reorder.Item value={t} dragListener={false} dragControls={controls} className="flex items-center gap-2 rounded-2xl bg-transparent px-1 py-1" whileDrag={{ scale: 1.02, boxShadow: "0 12px 30px rgba(0,0,0,.2)", background: "var(--surface)" }} transition={{ type: "spring", stiffness: 500, damping: 40 }}>
      <button aria-label="Drag to reorder" onPointerDown={(e) => controls.start(e)} className="grid h-11 w-8 shrink-0 cursor-grab touch-none place-items-center text-muted active:cursor-grabbing">
        <GripVertical size={17} />
      </button>
      <button onClick={onPlay} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Play ${t.title}`}>
        <TrackArt track={t} className="h-11 w-11 shrink-0 rounded-xl" />
        <span className="min-w-0">
          <span className="block truncate text-[14px] font-semibold">{t.title}</span>
          <span className="block truncate text-xs text-muted">{t.artist}</span>
        </span>
      </button>
      <button aria-label="Remove from queue" onClick={() => engine.removeFromQueue(t.qid)} className="press grid h-11 w-10 shrink-0 place-items-center text-muted">
        <X size={16} />
      </button>
    </Reorder.Item>
  );
}

export function QueueList({ compact }: { compact?: boolean }) {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const status = usePlayer((s) => s.status);
  const cur = usePlayer(currentTrack);
  const upcoming = queue.slice(index + 1);
  const askText = useUI((s) => s.askText);

  if (!queue.length) return <EmptyState kind="queue" title="Queue is empty" text="Play something, or add songs with “Play next” from any track menu." />;

  const save = () =>
    askText({
      title: "Save queue as playlist",
      initial: "My queue",
      confirm: "Save",
      onSubmit: (n) => {
        useLibrary.getState().createPlaylist(n, queue);
        toast.success(`Saved “${n}” to your library`);
      },
    });

  return (
    <div>
      {cur && (
        <div className="mb-3">
          <p className="eyebrow mb-1.5">Now playing</p>
          <div className="flex items-center gap-3 rounded-2xl bg-accent/10 p-2">
            <TrackArt track={cur} className="h-12 w-12 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold">{cur.title}</p>
              <p className="truncate text-xs text-muted">{cur.artist}</p>
            </div>
            <span className="pr-2 text-accenttext"><Equalizer playing={status === "playing"} /></span>
          </div>
        </div>
      )}
      <div className="mb-1.5 flex items-center justify-between">
        <p className="eyebrow">Next up · {upcoming.length}</p>
        <div className="flex gap-1">
          <button type="button" onClick={save} aria-label="Save queue as playlist" title="Save queue as playlist" className="press flex h-9 items-center gap-1.5 rounded-full bg-surface2 px-3 text-xs font-semibold"><Save size={13} /> {compact ? "" : "Save"}</button>
          <button type="button" onClick={() => { engine.clearUpcoming(); toast("Queue cleared"); }} aria-label="Clear upcoming queue" title="Clear upcoming queue" disabled={!upcoming.length} className="press flex h-9 items-center gap-1.5 rounded-full bg-surface2 px-3 text-xs font-semibold disabled:opacity-40"><Trash2 size={13} /> {compact ? "" : "Clear"}</button>
        </div>
      </div>
      {upcoming.length === 0 ? (
        <p className="flex items-center gap-2 py-6 text-sm text-muted"><ListMusic size={16} /> That&apos;s the last one — similar songs will play next if autoplay is on.</p>
      ) : (
        <Reorder.Group axis="y" values={upcoming} onReorder={(v) => engine.setUpcoming(v)} className="space-y-0.5">
          {upcoming.map((t, i) => (
            <Item key={t.qid} t={t} onPlay={() => engine.playIndex(index + 1 + i)} />
          ))}
        </Reorder.Group>
      )}
    </div>
  );
}
