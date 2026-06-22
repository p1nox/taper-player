# Taper Player — v0.1 Specification

**Status:** v0.1 shipped · **Last updated:** 2026-04-17 · **License:** MIT

Taper Player is an open-source, cross-platform desktop music player dedicated
to streaming the [Aadam Jacobs Collection](https://archive.org/details/aadamjacobs)
from the Internet Archive. It pairs a multi-theme browsing and playback
experience with a locally cached index of the ~10,000-show collection so the
archive is easy to explore, not just to query.

This document is the v0.1 product spec and acceptance record. For
implementation detail, see the companion docs:

- [ARCHITECTURE.md](ARCHITECTURE.md) — directory layout, runtime composition,
  data flow.
- [DATA.md](DATA.md) — IA proxy, normalizers, index loader, cache.
- [PLAYER.md](PLAYER.md) — `AudioEngine` internals, playback flows.
- [UI.md](UI.md) — layout, design tokens, view-by-view tour.
- [DEVELOPMENT.md](DEVELOPMENT.md) — setup, scripts, Tauri config.

Anything marked as future work is explicitly out of scope for the current
launch release.

---

## 1. Goals and non-goals

The primary goal is to give fans of the Aadam Jacobs Collection a dedicated,
low-friction way to listen to the archive. Secondary goals are to enable
discovery (browse by artist / year / venue, fuzzy global search) and to do
so without running any server infrastructure. The project is a fan tribute,
not an official part of the AJC project, and must remain a polite consumer
of Internet Archive bandwidth.

Explicit non-goals for v0.1: offline download/caching, last.fm
scrobbling, mobile apps, any write operations against archive.org, any
authentication, indexing of collections other than `aadamjacobs`, gapless
playback, and equalizer/visualizer surfaces. These are tracked in §10 and
are fair game for future versions. (Pure-CSS themes — originally listed
here as a non-goal — were added during v0.1; see §UI and the theme
catalog in [UI.md §9](UI.md).)

## 2. Key decisions (locked)

The architectural choices that drive the rest of this document:

- **Tauri 2 + React 19 + TypeScript** as the application framework.
- **Single integrated window** (custom layout) rather than two
  windows or a Winamp-skinned shell. Originally the spec called for a
  Webamp-in-the-corner approach; the v0.1 pivot was to replace Webamp
  entirely with a custom UI and an HTML5 Audio engine so the player feels
  native rather than emulated.
- **Live metadata strategy:** build the show index from Internet Archive
  advanced search, then cache the normalized result locally for fast
  future launches.
- **MP3 VBR default** for streaming with a per-show FLAC toggle.
- **Streaming only** — no offline cache in v0.1.
- **MVP scope:** player + library (search / artists / years / venues) +
  show detail. Nothing else.
- **Single public repository:** `taper-player` contains the app,
  documentation, release workflow, and all launch assets.

## 3. Repositories

### 3.1 `taper-player` (this repo)

The application. Tauri shell, Rust backend (HTTP proxy, IPC commands), React
frontend, multi-theme UI, all build/release configuration for macOS,
Windows, and Linux.

Directory layout:

```
taper-player/
├── src/                   # React + TypeScript frontend
│   ├── App.tsx            # Mounts <AppShell />
│   ├── AppShell.tsx       # Providers + TopBar + Sidebar + PlayerBar
│   ├── MainContent.tsx    # Routes current nav → view
│   ├── nav.tsx            # NavProvider (back/forward stack, search query)
│   ├── browse/            # SearchView, ArtistsView, YearsView, VenuesView, ShowList
│   ├── views/             # ShowView (full-page show detail)
│   ├── data/              # ia.ts, index.ts, IndexContext.tsx, types.ts
│   ├── player/            # engine.ts, PlayerContext.tsx, PlayerBar.tsx, playShow.ts
│   └── ui/                # app.css (design tokens + all styles)
├── src-tauri/             # Rust side
│   ├── src/main.rs        # Entry
│   ├── src/lib.rs         # Tauri builder + command registration
│   ├── src/ia.rs          # archive.org HTTP proxy, retries, rate limiting
│   ├── capabilities/
│   │   └── default.json   # Permissions for the main window
│   └── tauri.conf.json    # Window + build config
├── docs/                  # Product + engineering docs
├── public/
├── README.md
├── LICENSE                # MIT
└── package.json
```

## 4. Data model

### 4.1 Show record (cached in `localStorage`)

Each show is a flat object. `id` is the IA item identifier exactly as it
appears in `archive.org/details/<id>` — the stable key that maps back to
the live API. Treat every other field as optional.

```json
{
  "id": "ajc-rem-1983-07-19-tuts-chicago",
  "creator": "R.E.M.",
  "creatorNormalized": "rem",
  "date": "1983-07-19",
  "year": 1983,
  "venue": "Tut's",
  "city": "Chicago",
  "state": "IL",
  "country": "USA",
  "title": "R.E.M. Live at Tut's 1983-07-19",
  "formats": ["VBR MP3", "Flac", "Ogg Vorbis"],
  "lengthSec": 3420,
  "taper": "Aadam Jacobs",
  "source": "audience cassette",
  "addedAt": "2025-11-12T00:00:00Z"
}
```

`creatorNormalized` is lowercase, punctuation stripped, truncated to 64
chars. "R.E.M." and "REM" both collapse to `"rem"`, driving the artist
facet. See [DATA.md §3](DATA.md) for the full normalization rules.

### 4.2 Track record (fetched live from IA, not cached)

Track listings are pulled from `https://archive.org/metadata/<id>` at
show-open time. The relevant fields from `files[]` are `name`, `format`
(`VBR MP3`, `Flac`, etc.), `length`, `track`, and `title`. The client
filters by preferred format, dedups MP3 by base name preferring VBR, sorts
by track number, and builds URLs as
`https://archive.org/download/<id>/<name>`.

### 4.3 Search index

Runtime MiniSearch v7 index built in-memory from the normalized show array. Fields:
`creator`, `venue`, `city`, `title`, `year`. Boosts: `creator: 3`,
`venue: 1.5`, `city: 1.2`. Prefix and fuzzy (0.2) matching on every
keystroke; no debouncing needed at ~10k docs.

## 5. Internet Archive API usage

Two endpoints cover everything. The first is advanced search, used by the
app to build or refresh the local show index:

```
GET https://archive.org/advancedsearch.php
    ?q=collection:aadamjacobs
    &fl[]=identifier&fl[]=creator&fl[]=date&fl[]=venue
    &fl[]=coverage&fl[]=title&fl[]=format&fl[]=runtime
    &sort[]=date asc
    &rows=1000&page=N
    &output=json
```

The second is item metadata, used per show-open:

```
GET https://archive.org/metadata/<identifier>
```

Both are unauthenticated and CORS-permissive, but the app still routes them
through the Rust backend for three reasons: a project-identifying
`User-Agent` header, central retry/backoff on 429/503/5xx, and a single
place to swap in a different backend later. The Rust proxy caps
concurrency at 4 in-flight requests and enforces a minimum 200 ms gap
between successive requests. Retries: 3 attempts with 250 ms / 1 s / 4 s
backoff. See [DATA.md §1](DATA.md).

## 6. Tauri backend (Rust)

The Rust side does three things: proxy archive.org, enforce rate limits,
bootstrap the webview. It stays thin.

Two `#[tauri::command]` functions form the complete IPC surface for v0.1:

```rust
#[tauri::command]
async fn ia_metadata(identifier: String) -> Result<serde_json::Value, String>;

#[tauri::command]
async fn ia_search(query: String, page: u32) -> Result<serde_json::Value, String>;
```

`User-Agent: TaperPlayer/0.1 (+https://github.com/p1nox/taper-player)`.
30-second HTTP timeout. Identifier validation rejects empty strings and
anything containing `/`.

No database in v0.1. No local file writes other than Tauri's default logs.
Everything the app remembers between sessions lives in `localStorage`.

## 7. Frontend (React + TypeScript)

The frontend bootstraps in a single window and composes three providers
around the shell:

```
<PlayerProvider>        // singleton AudioEngine, useSyncExternalStore
  <NavProvider>         // back/forward stack, search query, route
    <IndexProvider>     // loadIndex() on mount; { index, status, error }
      <Shell />         // TopBar + Sidebar + MainContent + PlayerBar
```

See [ARCHITECTURE.md §3](ARCHITECTURE.md) for why the order matters.

### 7.1 Playback

A custom [`AudioEngine`](../src/player/engine.ts) class wraps an
`HTMLAudioElement`. It owns the queue, playback context
(`{ showId, showTitle }`), play/pause/seek/volume/shuffle/repeat state,
and reports changes to React via `useSyncExternalStore` with a shallow
equality short-circuit so redundant updates don't re-render the UI. Full
detail in [PLAYER.md](PLAYER.md).

No Webamp. No AudioContext. No Rust audio pipeline. The browser's media
element is the entire decoder.

### 7.2 UI shell

A three-section layout:

- **Top bar** (56 px): back/forward, home, search input pill, archive.org
  link.
- **Body**: 260 px sidebar (Your Library — Search / Artists / Years /
  Venues) + rounded main content card.
- **Player bar** (88 px, always visible): track cover, title / show
  context, transport (shuffle / prev / play-pause / next / repeat),
  scrubber with buffering indicator, volume slider with mute.

Navigation is a handwritten `{ stack, cursor }` router in
[`src/nav.tsx`](../src/nav.tsx). A `Route` is either `{ kind: "tab", tab }`
or `{ kind: "show", showId }`. The top-bar arrows map directly to
`back()` / `forward()`. See [UI.md](UI.md) for the per-view tour.

### 7.3 Index loader

On first render, `IndexProvider` calls `loadIndex()` which tries cache →
live IA in order. The splash panel shows the stage name while loading.
Refresh collection bypasses the cache and rebuilds the index from live IA.
See [DATA.md §4](DATA.md).

## 8. Build and package

Tauri handles all three targets with `yarn tauri build`. Release artifacts:
`.dmg` for macOS (unsigned in v0.1), `.msi` / `.exe` for Windows,
`.AppImage` / `.deb` for Linux. All attached to GitHub Releases; no
separate download site.

The auto-updater is a future concern. For now, the README points users to
the Releases page.

## 9. Etiquette and attribution

The repo README credits:

- Aadam Jacobs, for recording 10,000+ concerts and donating them.
- Brian Emerick and the volunteer digitization/cataloging team.
- The Internet Archive, for hosting the collection.
- Links to aadamjacobscollection.org and the archive.org collection page.

The project never presents itself as official. Any user-facing copy makes
clear this is a fan-made tool that streams from the public IA collection.

On network behavior: the Rust proxy's `User-Agent` identifies the app and
links to its repo so IA operators can reach out. Concurrency is capped at
4. Retries are bounded. The app does not prefetch, warm caches, or act
speculatively — it fetches show metadata only when the user opens that
show.

## 10. Roadmap

**v0.1 (shipped):** multi-theme UI, HTML5 Audio engine, library browse
(search / artists / years / venues), full-page show detail with tracklist
and MP3/FLAC toggle, always-visible player bar, back/forward navigation,
live IA index with local cache, polite Rust proxy.

**v0.2.0 (shipped):** launch release with GitHub-built desktop artifacts,
liked shows/tracks, listening history, manual collection refresh, refreshed
icons, and updated release documentation.

**v0.3:** low-risk additions and hardening:

- "Surprise me" — play a random show.
- Gapless / crossfade playback within a show.
- Vitest unit tests for the normalizer and nav helpers.
- Space-bar play/pause and other keyboard shortcuts.
- Additional theme variants beyond the four shipped in v0.1 (Dark, Light,
  Vintage I, Vintage II) — e.g. a "taper" skin, or accessibility-tuned
  high-contrast variants. Theme plumbing is already in place, so this is
  pure CSS.

**v0.4+:** offline download of individual shows with user-managed storage,
last.fm scrobbling, code-signed installers with auto-update, a companion
"today in AJC history" surface, potentially indexing additional IA
collections.

## 11. Open questions and risks

**Coordination with AJC.** Building independently was the right v0.1 call.
Reaching out around release for cross-promotion is low-cost and high-upside.

**IA API stability.** The index normalizer treats every field as optional
and the Rust proxy never trusts JSON shape — a format change should
degrade gracefully to "we can browse cached data but can't load new
shows" rather than crash. If a field disappears entirely, the index
rebuild will still succeed; only the display surface thins out.

**No Webamp dependency.** The original Winamp aesthetic is offered as a
pure-CSS skin via the theme switcher (see §UI). The `webamp` package has
been removed from `package.json` since nothing imported it.

**CSP is disabled.** `security.csp: null` in `tauri.conf.json` is fine for
v0.1 since `<audio>` needs unrestricted access to `archive.org/download/*`.
Tightening this to an explicit `media-src https://archive.org` is a v0.2
hardening task.

## 12. Acceptance — v0.1

The MVP is done when all of the following are true; all ticked as of
2026-04-17:

- [x] App launches into a single integrated window (no Webamp, no second
  window).
- [x] Six library views populate from the real index and local state:
  Search, Likes, Recent, Artists, Years, Venues.
- [x] Global search returns ranked fuzzy results on every keystroke.
- [x] Opening a show fetches live IA metadata and displays a tracklist.
- [x] "Play show" starts HTML5 playback from the first track; the player
  bar shows track info, transport, scrubber, and volume.
- [x] Double-clicking a tracklist row plays from that track.
- [x] The MP3/FLAC toggle switches the derivative when FLAC is available.
- [x] Back/forward navigation works across tabs and show pages.
- [x] The cache survives relaunch, and Refresh collection can rebuild the
  index from live IA search.
- [x] README and docs credit Aadam Jacobs, the AJC team, and IA; the
  archive.org link is reachable from the top bar.
- [x] Unsigned installers exist for macOS, Windows, and Linux with a
  GitHub Release.

## 13. Migration notes (from the original v0.1 draft)

The original spec described two Tauri windows and a Webamp-skinned player
with a companion Winamp-styled Browse window. Two pivots during the
build-out:

1. **Single window, Winamp-in-sidebar** — rejected because a boxed Winamp
   inside a modern shell felt like a mash-up rather than a cohesive app.
2. **No Winamp at all** — landed. Custom multi-theme UI with a bespoke
   HTML5 audio engine. The player surface is now a 88 px bottom bar with
   inline SVG icons. The Winamp aesthetic later came back as the pure-CSS
   Vintage I theme, joined by Vintage II (Windows Media Player era);
   both ship in v0.1 alongside Dark and Light.

The locked decisions in §2 reflect the final v0.1 choices, not the
original draft. The product scope (library + search + show detail + MP3
default / FLAC toggle) and the network hygiene (polite Rust proxy, index
bundle over live IA search) are unchanged from the original spec.

---

## Appendix A — References

- Aadam Jacobs Collection: https://archive.org/details/aadamjacobs
- IA Metadata API: https://archive.org/developers/metadata.html
- IA Advanced Search: https://archive.org/advancedsearch.php
- Tauri: https://tauri.app
- MiniSearch: https://github.com/lucaong/minisearch

## Appendix B — Glossary

**AJC** — Aadam Jacobs Collection.
**LMA** — Live Music Archive, the IA parent collection.
**Etree** — The trading-community metadata convention IA inherits for live
recordings.
**Derivative** — IA's term for a re-encoded version of the master file
(e.g. VBR MP3 and OGG derivatives generated from a FLAC source).
**Taper** — A fan who records live shows, often discreetly; in this
project, specifically Aadam Jacobs.
