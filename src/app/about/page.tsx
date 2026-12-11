import type { ReactNode } from "react";

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="text-lg font-extrabold">{title}</h2>
      <div className="mt-2 space-y-2 text-[15px] leading-relaxed text-muted">{children}</div>
    </section>
  );
}

export default function AboutPage() {
  return (
    <div className="space-y-4 pt-2">
      <p className="eyebrow">Help & about</p>
      <h1 className="text-[34px] font-extrabold leading-tight tracking-tight">How Nyx works</h1>
      <Block title="What you can import">
        <p>Spotify playlist, album and track links; YouTube playlist and video links; a pasted list of songs (one “Artist - Title” per line); or a Nyx share link.</p>
        <p>Spotify links are read from Spotify&apos;s public embed page and matched to YouTube. Spotify shares up to 100 songs per link, and private playlists can&apos;t be read — use the paste-list option instead.</p>
      </Block>
      <Block title="Playback">
        <p>Songs play through YouTube&apos;s official embedded player. Nyx never downloads, hosts or proxies audio or video. Embedded playback needs an internet connection and is subject to YouTube&apos;s ads and availability.</p>
        <p>If a song is blocked from embedding, Nyx tries other matches and then skips it. You can always choose another version from a track&apos;s menu.</p>
      </Block>
      <Block title="Known limitations">
        <p>Background playback on iPhone is limited with embedded players. iPhone also ignores volume changes, so crossfade becomes a quick gapless handoff there. Ads shown by YouTube can&apos;t be removed.</p>
      </Block>
      <Block title="Privacy">
        <p>There is no account and no tracking. Your library, history and settings live only in this browser (IndexedDB). Search and import requests pass through Nyx&apos;s server only to look up public metadata. Export a backup from Settings to move to another device.</p>
      </Block>
      <Block title="Legal">
        <p>Nyx is an independent project, not affiliated with Spotify or YouTube. Artwork and track data come from the public sources of each song. You are responsible for following the terms of the services you use.</p>
      </Block>
    </div>
  );
}
