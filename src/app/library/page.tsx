"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowUpDown, LayoutGrid, List, Pin, Plus, Search } from "lucide-react";
import { useLibrary } from "@/store/library";
import { useUI } from "@/store/ui";
import { useLongPress } from "@/lib/hooks";
import { openPlaylistMenu } from "@/lib/playlistMenu";
import { PlaylistArt } from "@/components/ui/PlaylistArt";
import { EmptyState } from "@/components/ui/Empty";
import { cn } from "@/lib/util";

type Sort = "recent" | "az" | "size";
const SORTS: { k: Sort; l: string }[] = [
  { k: "recent", l: "Recently updated" },
  { k: "az", l: "A to Z" },
  { k: "size", l: "Most songs" },
];

function Tile({ id, name, count, list, pinned, i }: { id: string; name: string; count: number; list: boolean; pinned?: boolean; i: number }) {
  const router = useRouter();
  const lp = useLongPress(() => openPlaylistMenu(id));
  return (
    <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(i, 14) * 0.02 }} className={list ? "" : "group"}>
      <button
        {...lp.bind}
        onClick={() => !lp.wasLong() && router.push(`/playlist/${id}`)}
        aria-label={`${name}, ${count} songs`}
        title={name}
        className={cn("press relative text-left", list ? "flex w-full items-center gap-4 rounded-2xl p-2 hover:bg-surface2" : "block aspect-square w-full")}
      >
        <span className={cn("relative block overflow-hidden ring-1 ring-line", list ? "h-14 w-14 shrink-0 rounded-[14px] shadow-soft" : "h-full w-full rounded-[12px]")}>
          <PlaylistArt id={id} className={cn("h-full w-full", !list && "transition-transform duration-300 group-hover:scale-[1.03]")} />
          {pinned && !list && <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/45 text-white"><Pin size={11} /></span>}
          {!list && (
            <span className="absolute inset-x-0 bottom-0 translate-y-full bg-gradient-to-t from-black/75 to-transparent p-2 pt-6 text-[11px] font-bold leading-tight text-white transition-transform group-hover:translate-y-0">
              <span className="line-clamp-2">{name}</span>
            </span>
          )}
        </span>
        {list && (
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-bold">{name}</span>
            <span className="block text-sm text-muted">{count} songs</span>
          </span>
        )}
      </button>
    </motion.div>
  );
}

export default function LibraryPage() {
  const router = useRouter();
  const ready = useLibrary((s) => s.ready);
  const playlists = useLibrary((s) => s.playlists);
  const plTracks = useLibrary((s) => s.plTracks);
  const likeCount = useLibrary((s) => Object.keys(s.likes).length);
  const [seg, setSeg] = useState<"playlists" | "albums">("playlists");
  const [sort, setSort] = useState<Sort>("recent");
  const [list, setList] = useState(false);
  const [q, setQ] = useState("");
  const openSheet = useUI((s) => s.openSheet);
  const askText = useUI((s) => s.askText);

  const items = useMemo(() => {
    const kind = seg === "albums" ? "album" : "playlist";
    let arr = playlists.filter((p) => p.kind === kind).map((p) => ({ id: p.id, name: p.name, count: plTracks[p.id]?.length ?? 0, pinned: p.pinned, t: p.updatedAt }));
    const s = q.trim().toLowerCase();
    if (s) arr = arr.filter((p) => p.name.toLowerCase().includes(s));
    arr.sort((a, b) => (sort === "az" ? a.name.localeCompare(b.name) : sort === "size" ? b.count - a.count : b.t - a.t));
    arr.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
    if (seg === "playlists" && !s) arr = [{ id: "liked", name: "Liked songs", count: likeCount, pinned: false, t: 0 }, ...arr];
    return arr;
  }, [playlists, plTracks, seg, sort, q, likeCount]);

  const newPlaylist = () => askText({ title: "New playlist", placeholder: "Give it a name", confirm: "Create", onSubmit: (n) => router.push(`/playlist/${useLibrary.getState().createPlaylist(n)}`) });

  return (
    <div className="safe-top pt-3 lg:pt-1">
      <div className="flex items-center justify-between gap-3">
        <button
          aria-label="Sort"
          onClick={() => openSheet({ title: "Sort by", actions: SORTS.map((s) => ({ label: `${s.l}${sort === s.k ? "  ✓" : ""}`, run: () => setSort(s.k) })) })}
          className="press grid h-9 w-9 place-items-center rounded-full bg-surface2 text-ink"
        >
          <ArrowUpDown size={16} />
        </button>
        <div role="tablist" className="flex rounded-full bg-surface2 p-1">
          {(["albums", "playlists"] as const).map((k) => (
            <button key={k} role="tab" aria-selected={seg === k} onClick={() => setSeg(k)} className={cn("relative h-8 rounded-full px-4 text-xs font-bold capitalize transition-colors", seg === k ? "text-ink" : "text-muted")}>
              {seg === k && <motion.span layoutId="lib-seg" className="absolute inset-0 rounded-full bg-surface shadow-soft" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
              <span className="relative">{k}</span>
            </button>
          ))}
        </div>
        <button aria-label={list ? "Grid view" : "List view"} onClick={() => setList(!list)} className="press grid h-9 w-9 place-items-center rounded-full bg-surface2 text-ink">
          {list ? <LayoutGrid size={16} /> : <List size={16} />}
        </button>
      </div>

      <div className="relative mx-auto mt-3.5 max-w-[240px]">
        <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" aria-label="Search library" className="h-9 w-full rounded-full bg-surface2 pl-9 pr-4 text-center text-xs font-medium ring-1 ring-line outline-none focus:ring-2 focus:ring-accent" />
      </div>

      {!ready ? (
        <div className="mt-4 grid grid-cols-3 gap-1.5">
          {Array.from({ length: 12 }, (_, i) => <div key={i} className="skeleton aspect-square rounded-[12px]" />)}
        </div>
      ) : seg === "albums" && items.length === 0 ? (
        <EmptyState kind="library" title="No albums yet" text="Import a Spotify album link and it will show up here with its artwork.">
          <Link href="/import" className="press inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-semibold text-accentfg">Import an album</Link>
        </EmptyState>
      ) : (
        <div className={cn("mt-4", list ? "space-y-1" : "grid grid-cols-3 gap-1.5 sm:grid-cols-4 sm:gap-2.5 lg:grid-cols-5")}>
          {items.map((p, i) => (
            <Tile key={p.id} id={p.id} name={p.name} count={p.count} pinned={p.pinned} list={list} i={i} />
          ))}
          {seg === "playlists" && !list && (
            <button onClick={newPlaylist} aria-label="New playlist" className="press grid aspect-square place-items-center rounded-[12px] border-2 border-dashed border-line text-muted">
              <Plus size={24} />
            </button>
          )}
        </div>
      )}
      {ready && seg === "playlists" && playlists.length === 0 && !q && (
        <EmptyState kind="import" title="Your library starts here" text="Paste a Spotify or YouTube playlist link and Nyx will turn it into a playable library.">
          <Link href="/import" className="press inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-semibold text-accentfg">Import a playlist</Link>
        </EmptyState>
      )}
      {seg === "playlists" && list && (
        <button onClick={newPlaylist} className="press mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line text-sm font-semibold text-muted"><Plus size={16} /> New playlist</button>
      )}
    </div>
  );
}
