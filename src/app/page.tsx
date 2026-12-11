"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, X } from "lucide-react";
import { useLibrary } from "@/store/library";
import { useSettings } from "@/store/settings";
import { useUI } from "@/store/ui";
import { engine } from "@/player/engine";
import { useHomeData } from "@/lib/reco";
import { isIOS, trackArt } from "@/lib/util";
import { HeroCarousel, MixCardSkeleton, PotdTile, QuickRail, Rail, RelatedRail, SectionHead, TrackRail, VinylCard, mixArt, useQuickPick, type HeroItem } from "@/components/home/Rails";
import { PlaylistArt } from "@/components/ui/PlaylistArt";
import type { Track } from "@/lib/types";

import { QUICK } from "@/lib/quick";

function QuickVinyl({ query, title }: { query: string; title: string }) {
  const q = useQuickPick(query);
  const songs = q.data?.songs.slice(0, 25) ?? [];
  if (q.isLoading) return <MixCardSkeleton />;
  if (!songs.length) return null;
  return (
    <VinylCard
      mix={{ id: `q-${query}`, title, subtitle: songs.slice(0, 3).map((s) => s.artist).join(", ") }}
      art={mixArt(songs)}
      label="Public playlist"
      bubbles={songs.slice(1, 5).map((s) => trackArt(s))}
      onPlay={() => engine.playQueue(songs, 0)}
    />
  );
}

function InstallCard() {
  const ev = useUI((s) => s.installEvent) as (Event & { prompt?: () => Promise<void> }) | null;
  const [gone, setGone] = useState(true);
  useEffect(() => {
    const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
    const id = requestAnimationFrame(() => setGone(!!standalone || localStorage.getItem("nyx-install-dismissed") === "1" || (!ev && !isIOS())));
    return () => cancelAnimationFrame(id);
  }, [ev]);
  if (gone) return null;
  return (
    <div className="card relative flex items-center gap-4 p-4">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent text-accentfg"><Download size={20} /></span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">Install Nyx</p>
        <p className="text-xs text-muted">One tap from your home screen, full-screen, works offline.</p>
      </div>
      <button onClick={() => (ev?.prompt ? void ev.prompt() : useUI.getState().set({ iosInstallOpen: true }))} className="press h-10 shrink-0 rounded-full bg-accent px-4 text-sm font-semibold text-accentfg">Install</button>
      <button aria-label="Dismiss" onClick={() => { localStorage.setItem("nyx-install-dismissed", "1"); setGone(true); }} className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center text-muted"><X size={14} /></button>
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const ready = useLibrary((s) => s.ready);
  const playlists = useLibrary((s) => s.playlists);
  const plTracks = useLibrary((s) => s.plTracks);
  const tracks = useLibrary((s) => s.tracks);
  const lastBackup = useSettings((s) => s.lastBackup);
  const hydrated = useSettings((s) => s.hydrated);
  const d = useHomeData();
  const q0 = useQuickPick(QUICK[0].q);
  const q1 = useQuickPick(QUICK[1].q);
  const q2 = useQuickPick(QUICK[2].q);
  const cold = ready && !d.hasHistory && playlists.length === 0;

  useEffect(() => {
    if (!ready || !hydrated || !playlists.length || Date.now() - lastBackup < 14 * 864e5) return;
    if (sessionStorage.getItem("nyx-bk")) return;
    sessionStorage.setItem("nyx-bk", "1");
    toast("Time for a backup? Keep your library safe.", { action: { label: "Back up", onClick: () => router.push("/settings#backup") }, duration: 8000 });
  }, [ready, hydrated, playlists.length, lastBackup, router]);

  const q0Songs = q0.data?.songs;
  const q1Songs = q1.data?.songs;
  const q2Songs = q2.data?.songs;

  const heroes = useMemo<HeroItem[]>(() => {
    const out: HeroItem[] = [];
    if (d.last) out.push({ id: "continue", eyebrow: "Continue listening", title: d.last.title, caption: `${d.last.artist} · pick up where you left off`, art: trackArt(d.last, true), seed: d.last.id, onPlay: () => engine.playQueue(d.continueTracks, 0) });
    for (const p of d.recentPlaylists.slice(0, 2)) {
      const first = tracks[plTracks[p.id]?.[0] ?? ""];
      out.push({ id: p.id, eyebrow: p.source === "manual" ? "Your playlist" : "Recently imported", title: p.name, caption: `${plTracks[p.id]?.length ?? 0} songs`, art: p.art ?? trackArt(first, true), seed: p.id, href: `/playlist/${p.id}` });
    }
    [q0Songs, q1Songs, q2Songs].forEach((songs = [], i) => {
      if (songs.length && out.length < (cold ? 4 : 4)) out.push({ id: `q${i}`, eyebrow: "Editor's pick", title: QUICK[i].title, caption: songs.slice(0, 3).map((s) => s.artist).join(" · "), art: trackArt(songs[0], true), seed: `q${i}`, onPlay: () => engine.playQueue(songs, 0) });
    });
    if (cold || out.length < 2) out.push({ id: "import", eyebrow: "Bring your music", title: "Import a playlist", caption: "Paste a Spotify or YouTube link — everything stays on your device.", seed: "import-card", href: "/import" });
    return out;
  }, [d.last, d.continueTracks, d.recentPlaylists, tracks, plTracks, q0Songs, q1Songs, q2Songs, cold]);

  const mixes = [...d.timeMixes];
  if (d.weekly.length >= 3) mixes.push({ id: "mix-week", title: "Most played this week", subtitle: "Your smart playlist", eyebrow: "SMART PLAYLIST", tracks: d.weekly });
  const heroLoading = !ready || (heroes.length < 2 && (q0.isLoading || q1.isLoading));

  return (
    <div className="space-y-7 pt-2">
      {heroLoading ? (
        <div className="space-y-2">
          <div className="skeleton h-3 w-24" />
          <div className="skeleton h-5 w-40" />
          <div className="skeleton h-[156px] w-[74vw] max-w-[296px] rounded-[22px]" />
        </div>
      ) : (
        <HeroCarousel items={heroes} />
      )}
      <InstallCard />

      <section>
        <SectionHead eyebrow="Blast today" />
        <Rail>
          {mixes.map((m) => (
            <VinylCard key={m.id} mix={m} label={m.eyebrow} art={mixArt(m.tracks)} bubbles={m.tracks.slice(1, 5).map((t) => trackArt(t))} onPlay={() => engine.playQueue(m.tracks, 0)} />
          ))}
          {mixes.length < 3 && QUICK.slice(3, 6 - Math.min(mixes.length, 2)).map((c) => <QuickVinyl key={c.q} query={c.q} title={c.title} />)}
        </Rail>
      </section>

      <section>
        <SectionHead eyebrow="Playlist of the day" />
        <Rail>
          {d.potd ? (
            <PotdTile id={d.potd.id} name={d.potd.name} count={d.potd.tracks.length} href={d.potd.href} onPlay={() => engine.playQueue(d.potd!.tracks, 0)} art={trackArt(d.potd.tracks[0], true)} />
          ) : (
            <PotdTile id="potd" name={QUICK[5].title} count={q2.data?.songs.length ?? 0} href="/discover" art={trackArt(q2.data?.songs[1], true)} onPlay={() => q2.data?.songs.length && engine.playQueue(q2.data.songs, 0)} />
          )}
          {q1.data?.songs.length ? (
            <PotdTile id="potd-2" name={QUICK[1].title} count={q1.data.songs.length} href="/discover" tag="Mix" art={trackArt(q1.data.songs[0], true)} onPlay={() => engine.playQueue(q1.data!.songs, 0)} />
          ) : null}
        </Rail>
      </section>

      {d.continueTracks.length > 0 && (
        <section>
          <SectionHead eyebrow="Jump back in" title="Continue listening" />
          <TrackRail tracks={d.continueTracks} />
        </section>
      )}
      {d.seeds[0] && <RelatedRail seed={d.seeds[0]} eyebrow={`Because you played`} title={d.seeds[0].title} />}
      {d.rediscover.length > 0 && (
        <section>
          <SectionHead eyebrow="Liked, but not lately" title="Rediscover favorites" />
          <TrackRail tracks={d.rediscover} />
        </section>
      )}
      {d.seeds[1] && <RelatedRail seed={d.seeds[1]} eyebrow="More like this" title={`More like ${d.seeds[1].artist}`} />}
      {d.weekly.length >= 3 && (
        <section>
          <SectionHead eyebrow="Smart playlist" title="Most played this week" />
          <TrackRail tracks={d.weekly} />
        </section>
      )}
      {d.artistRails.map((r) => (
        <section key={r.artist}>
          <SectionHead eyebrow="From your listening" title={r.artist} />
          <TrackRail tracks={r.tracks as Track[]} />
        </section>
      ))}
      {d.recentPlaylists.length > 0 && (
        <section>
          <SectionHead eyebrow="Recently imported" action={<Link href="/library" className="text-xs font-bold text-accenttext">See all</Link>} />
          <Rail>
            {d.recentPlaylists.map((p) => (
              <Link key={p.id} href={`/playlist/${p.id}`} className="press w-36 shrink-0 snap-start">
                <PlaylistArt id={p.id} className="aspect-square w-full rounded-[22px] shadow-soft" />
                <p className="mt-2 truncate text-[13px] font-bold">{p.name}</p>
                <p className="text-xs text-muted">{plTracks[p.id]?.length ?? 0} songs</p>
              </Link>
            ))}
          </Rail>
        </section>
      )}
      {(cold || d.continueTracks.length < 4) && QUICK.slice(3, 6).map((c) => <QuickRail key={c.q} query={c.q} title={c.title} />)}
    </div>
  );
}
