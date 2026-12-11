# Nyx — music streaming PWA

Paste a Spotify or YouTube playlist link (or search, or paste a song list) and play everything through a hidden YouTube IFrame player. No login, no paid services, no keys. All data lives on-device (IndexedDB via Dexie).

## Architecture (5 lines)
1. **Next.js 16 App Router + React 19 + Tailwind 4**, client-heavy UI; Zustand stores (`library`, `player`, `settings`, `ui`) mirror Dexie tables; progress ticks live in a separate tiny store.
2. **PlayerEngine** (`src/player/engine.ts`) — singleton with two YT decks (A/B), typed status machine, 8s load watchdog, candidate fallback (top 5 per track), stall recovery, equal-power crossfade, sleep timer, session resume, `window.__aura` debug hook.
3. **API routes** (`src/app/api/*`) return `{ok, error?, ...}` JSON only: `yt-playlist`, `spotify-playlist` (public embed-page parser + oEmbed fallback), `match` (fuse.js ranking), `search`, `related` (youtubei.js). Zod validation, SSRF-safe host allow-list, LRU cache, `s-maxage` headers, lenient rate limit (`RATE_LIMIT=off` disables).
4. **Importer** (`src/lib/importer.ts`) — first page fast, background pagination, matching at concurrency 5, persisted per match, cancel/resume, re-sync (add only new).
5. **Design**: pearl/satin light theme (hero) and separately designed dark theme, indigo accent (optional dynamic accent from artwork), floating pill nav, glass sidebar + queue panel on desktop. PWA with service worker (never touches `/api/*`).

## Develop
```bash
npm install
npm run dev          # dev server
npm run build && npm start
```
`scripts/smoke.mjs` (Playwright, needs `playwright` installed elsewhere) and `scripts/debug.mjs` are the only test helpers. Open the app with `?nosw=1` to skip the service worker.

## Notes
- **Audio** only ever comes from YouTube's official embedded player. Nyx never downloads, proxies or extracts media.
- **iOS**: background play with an iframe is limited; volume control is ignored so crossfade becomes a gapless handoff. Iframe ads can't be removed.
- **Notifications**: Media Session is primary. Optional *local* notifications (import finished / sleep timer) behind a Settings toggle. **No server push.**
- **Offline**: library and UI work offline; playback needs internet.
- See `KNOWN_ISSUES.md` and `PROGRESS.md`.
