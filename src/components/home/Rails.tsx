"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Play } from "lucide-react";
import type { ReactNode } from "react";
import { engine } from "@/player/engine";
import { api } from "@/lib/api";
import { Art, TrackArt } from "@/components/ui/Art";
import { PlaylistArt } from "@/components/ui/PlaylistArt";
import { trackArt } from "@/lib/util";
import type { Mix, Track } from "@/lib/types";

export function SectionHead({ eyebrow, title, action }: { eyebrow: string; title?: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between">
      <div>
        <p className="text-[13px] font-extrabold uppercase tracking-[0.04em] text-accenttext">{eyebrow}</p>
        {title && <h2 className="mt-0.5 text-[20px] font-extrabold leading-tight tracking-tight text-ink">{title}</h2>}
      </div>
      {action}
    </div>
  );
}

export function Rail({ children }: { children: ReactNode }) {
  return <div className="no-scrollbar -mx-5 flex snap-x gap-4 overflow-x-auto px-5 pb-2 lg:-mx-8 lg:px-8">{children}</div>;
}

export function RailSkeleton() {
  return (
    <Rail>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="w-36 shrink-0">
          <div className="skeleton aspect-square" />
          <div className="skeleton mt-2 h-3 w-24" />
        </div>
      ))}
    </Rail>
  );
}

export function MiniCard({ track, context }: { track: Track; context: Track[] }) {
  return (
    <button onClick={() => engine.playTrack(track, context)} className="press w-36 shrink-0 snap-start text-left" aria-label={`Play ${track.title}`}>
      <TrackArt track={track} className="aspect-square w-full rounded-[22px] shadow-soft" />
      <p className="mt-2 truncate text-[13px] font-bold">{track.title}</p>
      <p className="truncate text-xs text-muted">{track.artist}</p>
    </button>
  );
}

export function TrackRail({ tracks }: { tracks: Track[] }) {
  return (
    <Rail>
      {tracks.map((t) => (
        <MiniCard key={t.id} track={t} context={tracks} />
      ))}
    </Rail>
  );
}

/** Rail fed by /api/related for a seed track (cached by TanStack Query + IndexedDB). */
export function RelatedRail({ seed, eyebrow, title }: { seed: Track; eyebrow: string; title: string }) {
  const q = useQuery({
    queryKey: ["related", seed.videoId],
    queryFn: ({ signal }) => api<{ tracks: Track[] }>("/api/related", { videoId: seed.videoId, title: `${seed.artist} ${seed.title}` }, { signal }),
    enabled: !!seed.videoId,
    staleTime: 6 * 3600_000,
  });
  if (q.isError || (q.data && q.data.tracks.length === 0)) return null;
  return (
    <section>
      <SectionHead eyebrow={eyebrow} title={title} />
      {q.isLoading ? <RailSkeleton /> : <TrackRail tracks={q.data!.tracks} />}
    </section>
  );
}

export function useQuickPick(query: string) {
  return useQuery({
    queryKey: ["quick", query],
    queryFn: ({ signal }) => api<{ songs: Track[] }>("/api/search", { q: query }, { signal }),
    staleTime: 12 * 3600_000,
  });
}

export function QuickRail({ query, title, eyebrow = "EDITOR'S PICK" }: { query: string; title: string; eyebrow?: string }) {
  const q = useQuickPick(query);
  const songs = q.data?.songs.slice(0, 14) ?? [];
  if (q.isError || (q.data && songs.length === 0)) return null;
  return (
    <section>
      <SectionHead
        eyebrow={eyebrow}
        title={title}
        action={songs.length ? <button onClick={() => engine.playQueue(songs, 0)} className="press flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-xs font-bold shadow-soft"><Play size={12} fill="currentColor" /> Play all</button> : undefined}
      />
      {q.isLoading ? <RailSkeleton /> : <TrackRail tracks={songs} />}
    </section>
  );
}

/* ---------- hero carousel ---------- */
export interface HeroItem {
  id: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  caption: string;
  art?: string;
  seed: string;
  href?: string;
  onPlay?: () => void;
}

export function HeroCarousel({ items }: { items: HeroItem[] }) {
  return (
    <div className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-5 pb-2 lg:-mx-8 lg:px-8">
      {items.map((it, i) => {
        const card = (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05, type: "spring", stiffness: 280, damping: 28 }}
            className="w-[74vw] max-w-[296px] shrink-0 snap-start sm:w-[296px]"
          >
            <div className="mb-2 px-0.5">
              <p className="truncate text-[10px] font-bold uppercase tracking-[0.08em] text-muted">{it.eyebrow}</p>
              <h3 className="truncate text-[19px] font-extrabold leading-tight tracking-tight text-ink">{it.title}</h3>
              <p className="script truncate text-[15px] leading-tight text-accenttext">{it.subtitle ?? "Nyx Music"}</p>
            </div>
            <div className="relative h-[156px] w-full overflow-hidden rounded-[22px] bg-[#111322] shadow-soft">
              <Art src={it.art} seed={it.seed} className="absolute inset-0 h-full w-full" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/45" />
              <p className="absolute left-3.5 right-3.5 top-3 truncate text-[11.5px] font-bold text-white/95">{it.title}</p>
              <p className="absolute bottom-3.5 left-3.5 right-14 line-clamp-2 text-[11px] font-medium leading-snug text-white/85">{it.caption}</p>
              <span className="glass absolute bottom-3 right-3 grid h-9 w-9 place-items-center rounded-full text-white ring-1 ring-white/30" style={{ background: "rgba(255,255,255,0.22)" }}>
                <Play size={15} fill="currentColor" className="ml-0.5" />
              </span>
            </div>
          </motion.div>
        );
        return it.onPlay ? (
          <button key={it.id} onClick={it.onPlay} aria-label={`${it.title}. ${it.caption}`} className="press snap-start text-left">
            {card}
          </button>
        ) : (
          <Link key={it.id} href={it.href ?? "/"} aria-label={it.title} className="press snap-start">
            {card}
          </Link>
        );
      })}
    </div>
  );
}

/* ---------- vinyl (BLAST TODAY style) card ---------- */
export function VinylCard({ mix, art, label, bubbles, onPlay }: { mix: Pick<Mix, "title" | "subtitle" | "id">; art?: string; label: string; bubbles: (string | undefined)[]; onPlay: () => void }) {
  return (
    <button
      onClick={onPlay}
      className="press relative flex w-[168px] shrink-0 snap-start flex-col items-center rounded-[24px] bg-surface2 px-3.5 pb-4 pt-4 text-center ring-1 ring-line transition-shadow hover:shadow-soft"
      aria-label={`Play ${mix.title}`}
    >
      <div className="relative h-[104px] w-[104px]">
        <div className="h-full w-full rounded-full p-[3px] shadow-soft" style={{ background: "conic-gradient(from 30deg, #c9a24a, #f6e3a1, #b88a2e, #f2d27a, #c9a24a)" }}>
          <div className="relative h-full w-full overflow-hidden rounded-full bg-surface">
            <Art src={art} seed={mix.id} className="h-full w-full" />
          </div>
        </div>
        {bubbles[0] !== undefined && (
          <span className="absolute -left-1.5 top-2 h-7 w-7 overflow-hidden rounded-full shadow-soft ring-2 ring-surface2">
            <Art src={bubbles[0]} seed={`${mix.id}-b0`} className="h-full w-full" />
          </span>
        )}
        {bubbles[1] !== undefined && (
          <span className="absolute -left-2 bottom-4 h-6 w-6 overflow-hidden rounded-full shadow-soft ring-2 ring-surface2">
            <Art src={bubbles[1]} seed={`${mix.id}-b1`} className="h-full w-full" />
          </span>
        )}
        {bubbles[2] !== undefined && (
          <span className="absolute -right-1.5 bottom-2 h-7 w-7 overflow-hidden rounded-full shadow-soft ring-2 ring-surface2">
            <Art src={bubbles[2]} seed={`${mix.id}-b2`} className="h-full w-full" />
          </span>
        )}
      </div>
      <p className="mt-3 w-full truncate text-[9.5px] font-bold uppercase tracking-[0.08em] text-muted">{label}</p>
      <p className="mt-0.5 w-full truncate text-[15px] font-extrabold leading-tight text-ink">{mix.title}</p>
      <p className="mt-0.5 w-full truncate text-[11px] text-muted">{mix.subtitle}</p>
    </button>
  );
}

export function MixCardSkeleton() {
  return <div className="skeleton h-[204px] w-[168px] shrink-0 rounded-[24px]" />;
}

export function mixArt(tracks: Track[], i = 0) {
  return trackArt(tracks[i]);
}

/* ---------- playlist of the day tile ---------- */
export function PotdTile({ id, name, count, art, href, tag = "Playlist", onPlay }: { id: string; name: string; count: number; art?: string; href: string; tag?: string; onPlay: () => void }) {
  return (
    <div className="relative aspect-[1.08/1] w-[168px] shrink-0 snap-start overflow-hidden rounded-[22px] bg-surface2 shadow-soft ring-1 ring-line">
      <Link href={href} className="block h-full w-full" aria-label={`Open ${name}`}>
        {art ? <Art src={art} seed={id} className="h-full w-full" /> : <PlaylistArt id={id} className="h-full w-full" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
      </Link>
      <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full bg-white/25 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-md">
        {tag}
      </span>
      <div className="pointer-events-none absolute bottom-3 left-3 right-12 text-white">
        <h3 className="truncate text-[14px] font-extrabold leading-tight">{name}</h3>
        <p className="truncate text-[11px] text-white/80">{count ? `${count} songs` : "Tap to explore"}</p>
      </div>
      <button onClick={onPlay} aria-label={`Play ${name}`} className="press absolute bottom-2.5 right-2.5 grid h-8 w-8 place-items-center rounded-full bg-white/25 text-white backdrop-blur-md ring-1 ring-white/30">
        <Play size={13} fill="currentColor" className="ml-0.5" />
      </button>
    </div>
  );
}
