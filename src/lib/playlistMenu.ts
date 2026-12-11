"use client";
import { toast } from "sonner";
import { engine } from "@/player/engine";
import { resolveList, useLibrary } from "@/store/library";
import { useUI, type SheetAction } from "@/store/ui";
import { resumeMatching, resyncPlaylist } from "./importer";
import { shareLink } from "./menus";

export function deleteWithUndo(id: string, after?: () => void) {
  const snap = useLibrary.getState().deletePlaylist(id);
  if (!snap) return;
  after?.();
  toast(`Deleted “${snap.playlist.name}”`, {
    duration: 7000,
    action: { label: "Undo", onClick: () => useLibrary.getState().restorePlaylist(snap) },
  });
}

export function openPlaylistMenu(id: string, o: { after?: () => void } = {}) {
  const lib = useLibrary.getState();
  const list = resolveList(lib, id);
  if (!list) return;
  const pl = list.playlist;
  const actions: SheetAction[] = [
    { label: "Play", run: () => engine.playQueue(list.tracks, 0) },
    { label: "Shuffle play", run: () => engine.playQueue(list.tracks, 0, { shuffle: true }) },
    { label: "Add to queue", run: () => engine.addManyToEnd(list.tracks) },
  ];
  if (pl) {
    actions.push(
      {
        label: "Rename",
        run: () => useUI.getState().askText({ title: "Rename playlist", initial: pl.name, onSubmit: (n) => useLibrary.getState().renamePlaylist(id, n) }),
      },
      { label: pl.pinned ? "Unpin" : "Pin to top", run: () => useLibrary.getState().togglePin(id) },
      {
        label: "Duplicate",
        run: () => {
          useLibrary.getState().duplicatePlaylist(id);
          toast.success("Duplicated");
        },
      },
      { label: "Share link", run: () => void shareLink(pl.name, list.tracks) },
    );
    if (pl.sourceUrl) actions.push({ label: "Re-sync (add new songs)", run: () => void resyncPlaylist(id) });
    if (list.tracks.some((t) => !t.videoId)) actions.push({ label: "Match remaining songs", run: () => void resumeMatching(id) });
    actions.push({ label: "Delete", danger: true, run: () => deleteWithUndo(id, o.after) });
  }
  useUI.getState().openSheet({ title: list.name, subtitle: `${list.tracks.length} songs`, actions });
}
