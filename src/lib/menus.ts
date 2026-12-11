"use client";
import { toast } from "sonner";
import { engine } from "@/player/engine";
import { useLibrary } from "@/store/library";
import { useUI, type SheetAction } from "@/store/ui";
import { api } from "@/lib/api";
import { fmtTime } from "@/lib/util";
import type { Candidate, Track } from "@/lib/types";

export function openAddToPlaylist(tracks: Track[]) {
  const lib = useLibrary.getState();
  const ui = useUI.getState();
  const actions: SheetAction[] = [
    {
      label: "＋  New playlist…",
      run: () =>
        ui.askText({
          title: "New playlist",
          placeholder: "Give it a name",
          confirm: "Create",
          onSubmit: (name) => {
            lib.createPlaylist(name, tracks);
            toast.success(`Created “${name}” with ${tracks.length} song${tracks.length > 1 ? "s" : ""}`);
          },
        }),
    },
    ...lib.playlists.map<SheetAction>((p) => ({
      label: p.name,
      run: () => {
        const n = lib.addToPlaylist(p.id, tracks);
        toast.success(n ? `Added ${n} to ${p.name}` : `Already in ${p.name}`);
      },
    })),
  ];
  ui.openSheet({ title: "Add to playlist", subtitle: tracks.length > 1 ? `${tracks.length} songs` : tracks[0]?.title, actions });
}

export async function openVersionPicker(track: Track) {
  const ui = useUI.getState();
  let cands: Candidate[] = track.candidates ?? [];
  if (cands.length < 2) {
    const id = toast.loading("Looking for other versions…");
    try {
      const r = await api<{ candidates: Candidate[] }>("/api/match", { title: track.title, artist: track.artist, duration: track.duration });
      cands = r.candidates;
    } catch {
      /* ignore */
    }
    toast.dismiss(id);
  }
  if (!cands.length) return void toast("No other versions found for this one.");
  ui.openSheet({
    title: "Pick another version",
    subtitle: `${track.title} — ${track.artist}`,
    actions: cands.map((c) => ({
      label: `${c.title}  ·  ${c.channel}  ·  ${fmtTime(c.duration)}${c.videoId === track.videoId ? "  ✓" : ""}`,
      run: () => engine.pickVersion(track, c, cands),
    })),
  });
}

export function openTrackMenu(
  track: Track,
  o: { context?: Track[]; onRemove?: () => void; removeLabel?: string; extra?: SheetAction[] } = {},
) {
  const lib = useLibrary.getState();
  const liked = !!lib.likes[track.id];
  useUI.getState().openSheet({
    title: track.title,
    subtitle: track.artist,
    actions: [
      { label: "Play next", run: () => engine.addNext(track) },
      { label: "Add to queue", run: () => engine.addToEnd(track) },
      { label: liked ? "Remove from liked songs" : "Add to liked songs", run: () => void lib.toggleLike(track) },
      { label: "Add to playlist…", run: () => openAddToPlaylist([track]) },
      { label: "Report a bad match · pick another version", run: () => void openVersionPicker(track) },
      ...(o.extra ?? []),
      ...(o.onRemove ? [{ label: o.removeLabel ?? "Remove", danger: true, run: o.onRemove }] : []),
    ],
  });
}

export async function shareLink(name: string, tracks: Track[]) {
  const compact = [name, tracks.map((t) => [t.videoId ?? "", t.title, t.artist])];
  const json = JSON.stringify(compact);
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const url = `${location.origin}/import?s=${b64}`;
  if (url.length > 7000) toast("That's a big playlist — the link may not work everywhere.");
  try {
    if (navigator.share) await navigator.share({ title: name, url });
    else {
      await navigator.clipboard.writeText(url);
      toast.success("Share link copied");
    }
  } catch {
    /* cancelled */
  }
}

export function decodeShare(s: string): { name: string; tracks: Track[] } | null {
  try {
    const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    const [name, rows] = JSON.parse(json) as [string, [string, string, string][]];
    const tracks = rows.map<Track>(([vid, title, artist]) => ({
      id: vid ? `yt:${vid}` : `m:${(artist + title).toLowerCase().replace(/\W+/g, "").slice(0, 40)}`,
      videoId: vid || undefined,
      title,
      artist,
      source: "manual",
    }));
    return { name, tracks };
  } catch {
    return null;
  }
}
