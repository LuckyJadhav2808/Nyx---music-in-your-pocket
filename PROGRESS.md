# Nyx progress
- [x] Phase 1 scaffold: tokens, light/dark themes, shell (pill nav, sidebar, top bar), Dexie schema (`src/lib/idb.ts`)
- [x] Phase 2 core playback: two-deck engine (`src/player`), search, mini player, `window.__aura`
- [x] Phase 3 import: `/api/*`, importer with progress/cancel/resume/re-sync, playlist detail (cover-flow, grid/list, multi-select)
- [x] Phase 4 library, CRUD, settings, backup export/import
- [x] Phase 5 now playing (palette halo), queue (drag reorder), lyrics (LRCLIB), crossfade, Media Session, shortcuts, command palette
- [x] Phase 6 design pass, Home recommendations (affinity, time-of-day mixes, related rails), onboarding, empty/loading/error states
- [x] Phase 7 PWA (manifest, sw.js, icons), README, KNOWN_ISSUES, verification

Notes
- Stack: Next 16, zustand, Dexie, TanStack Query (+IndexedDB persister), motion, youtubei.js + youtube-sr (server).
- Selectors that return new arrays/objects MUST NOT be used with zustand hooks (caused React #185 once; fixed in Nav.tsx).
- Verification: `scripts/smoke.mjs` 10/10 PASS (playback reached "playing"); API curl checks pass; Spotify embed parsing verified.
- Headless Chromium needs libs extracted to /tmp/libs (no root) — see KNOWN_ISSUES.
