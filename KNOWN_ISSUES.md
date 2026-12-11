# Known issues & limitations

- **iOS background playback**: YouTube iframes are throttled/suspended in the background on iOS. A silent looping `<audio>` keepalive + Media Session is used, but background play is not guaranteed.
- **iOS crossfade**: iOS Safari ignores `setVolume` on embedded players. Nyx falls back to a quick gapless handoff (stated in Settings).
- **Ads**: ads served inside the YouTube iframe cannot be removed.
- **Embed-blocked songs**: some videos can't be embedded (errors 101/150). Nyx tries up to 5 stored candidates, then skips with a toast; the track shows "Pick another version".
- **Spotify**: parsed from the *unofficial* public embed page (`__NEXT_DATA__`). It may break if Spotify changes the page; it returns max ~100 tracks per link and cannot read private playlists. UI fallback: Retry, "Paste your song list", "Import a YouTube playlist instead".
- **Search**: generic genre queries (e.g. "jazz songs") often return only hour-long mixes from YouTube; artist/title queries work best. Some queries intermittently return no songs (upstream); empty rails hide themselves.
- **Region setting** is stored but not yet applied to search (youtube-sr has no region option).
- **Headless verification**: crossfade trigger-by-time could not be exercised end to end because seeking near the end of a track stalls in headless Chromium; the preload → equal-power ramp → deck swap path was verified by invoking it directly (volumes ramped 99/2 → 0/100, old deck stopped, index advanced). The stall watchdog (buffering → recovering → skip) was observed working.
- **Playlist matching speed**: Spotify imports match ~5 songs at a time (each ~2–6s); long playlists keep matching in the background and unmatched songs are matched lazily when played.
- No server push notifications (by design). Local notifications only (import finished, sleep timer), behind a Settings toggle.
- Screenshots in the PWA manifest are generated placeholders (`scripts/icons.mjs`).
