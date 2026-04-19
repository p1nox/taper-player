# Architecture

Taper Player is a Tauri 2 desktop app that streams the
[Aadam Jacobs Collection](https://archive.org/details/aadamjacobs) from the
Internet Archive. This document describes how the v0.1 codebase is laid out
and how data flows between the Rust backend and the React frontend.

Companion docs:
- [DATA.md](DATA.md) — index pipeline, IA proxy, MiniSearch, cache layer.
- [PLAYER.md](PLAYER.md) — `AudioEngine`, `PlayerBar`, play-show flow.
- [UI.md](UI.md) — layout, design tokens, view-by-view tour.
- [DEVELOPMENT.md](DEVELOPMENT.md) — dev setup, scripts, Tauri config.
- [SPEC.md](SPEC.md) — product-level v0.1 specification.

## 1. Top-level shape

A single Tauri window (`main`, 1280×820, min 1024×640) hosts a React 19 +
TypeScript SPA styled to feel Spotify-like, with a switchable theme
system (Dark default, plus Light, Vintage I, Vintage II — see
[UI.md §9](UI.md)). The Rust side is intentionally thin: it exists to
proxy archive.org so the app can hold a project-identifying User-Agent,
enforce polite rate limits, and retry transient failures. Audio playback
is done in the webview with the HTML5 `<audio>` element — no Rust audio
pipeline, no native player.

```
┌────────────────────────────── Tauri window ──────────────────────────────┐
│                                                                          │
│  ┌─ TopBar (back/forward, home, search, archive.org link) ──────────┐    │
│  ├─ Sidebar (Library: Search / Artists / Years / Venues) ─ Content ─┤    │
│  │                                                                  │    │
│  │  MainContent routes to SearchView / ArtistsView / YearsView /    │    │
│  │  VenuesView / ShowView based on the nav stack.                   │    │
│  │                                                                  │    │
│  └──────────────────────────────────────────────────────────────────┘    │
│  ┌─ PlayerBar (always visible: track, transport, scrubber, volume) ─┐    │
│  └──────────────────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────────────────┘
                                │  invoke("ia_search" | "ia_metadata")
                                ▼
┌────────────────────── Rust (src-tauri) ──────────────────────────────────┐
│  IaClient:  reqwest + Semaphore(4) + 200ms min gap + 3-retry backoff     │
│   ├─ ia_search(query, page)  → advancedsearch.php                        │
│   └─ ia_metadata(identifier) → archive.org/metadata/<id>                 │
└──────────────────────────────────────────────────────────────────────────┘
```

Nothing in Rust holds playback state, and nothing in the frontend talks to
archive.org except through the two IPC commands.

## 2. Directory layout

```
taper-player/
├── src/                          # React + TypeScript frontend
│   ├── App.tsx                   # Mounts <AppShell />
│   ├── AppShell.tsx              # Providers + TopBar + Sidebar + <MainContent /> + <PlayerBar />
│   ├── MainContent.tsx           # Routes nav.current → view
│   ├── nav.tsx                   # NavProvider (router: back/forward stack, search query)
│   ├── browse/
│   │   ├── SearchView.tsx        # MiniSearch-backed results list
│   │   ├── ArtistsView.tsx       # Split: alphabetized artists | their shows
│   │   ├── YearsView.tsx         # Year card grid | shows for the selected year
│   │   ├── VenuesView.tsx        # Split with count/name sort toggle
│   │   ├── ShowList.tsx          # Virtual-less list of show rows
│   │   └── helpers.ts            # displayArtist, showRowLabel, formatDuration
│   ├── views/
│   │   └── ShowView.tsx          # Full-page show detail with tracklist
│   ├── data/
│   │   ├── types.ts              # Show, ShowDetail, TrackFile, IndexMeta, PreferredFormat
│   │   ├── ia.ts                 # IPC wrappers + normalizeSearchDoc/normalizeMetadata
│   │   ├── index.ts              # loadIndex(): cache → GitHub → live-IA fallback
│   │   └── IndexContext.tsx      # IndexProvider (bootstraps loadIndex once)
│   ├── player/
│   │   ├── engine.ts             # AudioEngine class (HTML5 Audio wrapper)
│   │   ├── PlayerContext.tsx     # Binds engine to React via useSyncExternalStore
│   │   ├── PlayerBar.tsx         # Bottom bar: transport + scrubber + volume
│   │   └── playShow.ts           # playShowFromIndex(): fetch metadata → build queue
│   ├── theme/
│   │   └── ThemeContext.tsx      # ThemeProvider: data-theme on <html>, localStorage
│   └── ui/
│       └── app.css               # Design tokens + all component styles + theme overrides
├── src-tauri/
│   ├── src/
│   │   ├── main.rs               # Entry point → lib::run()
│   │   ├── lib.rs                # Tauri builder, registers IaClient + commands
│   │   └── ia.rs                 # IaClient, ia_search, ia_metadata
│   ├── capabilities/default.json # Window permissions (core:default, opener:default)
│   └── tauri.conf.json           # Single "main" window, csp: null
├── docs/                         # This directory
├── public/
├── package.json
└── README.md
```

## 3. Runtime composition

Cross-cutting concerns are mounted once as providers wrapping the shell.
`AppShell.tsx` nests them as
`ThemeProvider → PlayerProvider → NavProvider → IndexProvider → Shell`.
The inner three are load-bearing in that exact order; `ThemeProvider`
wraps on the outside because it only touches `<html>` and has no
dependency on the others.

- **`ThemeProvider`** reads `taper-player:theme` from `localStorage` on
  mount and sets `data-theme` on `document.documentElement`. Exposes
  `{ theme, setTheme }` via `useTheme()`. See [UI.md §9](UI.md).
- **`PlayerProvider`** is outermost of the load-bearing trio because it
  owns a singleton `AudioEngine` that must survive every re-render of
  the UI. The engine is created once in a `useRef` and subscribed to
  through `useSyncExternalStore` so every consumer re-renders only when
  engine state actually changes (and only on shallow-equal state diffs —
  see [PLAYER.md](PLAYER.md)).
- **`NavProvider`** holds the router (tab/show route, back/forward stack,
  search query string). The search input in the top bar writes directly into
  `nav.setSearchQuery` and navigates to the search tab on first keystroke.
- **`IndexProvider`** triggers `loadIndex()` exactly once on mount and
  exposes `{ index, status, detail, error }`. Views read this and bail out
  while `index` is `null` (the splash screen). See [DATA.md](DATA.md).

## 4. Navigation model

The nav layer is a custom 15-line router rather than a real history library.
A `Route` is either a tab (`search | artists | years | venues`) or a show
(`{ kind: "show", showId }`). State is `{ stack: Route[], cursor: number }`:

- `push(route)` truncates forward history and appends.
- `goToTab` / `goToShow` short-circuit if the top route already matches.
- `back` / `forward` move the cursor, which is also what `canBack` /
  `canForward` read from. The TopBar's arrow buttons call into this.

The search input on the top bar is a special case: typing in it sets
`searchQuery` and navigates to the `search` tab if we're not already there.
`SearchView` reads the query from `useNav()` directly, so search query is
global state, not per-view state.

## 5. Data flow

Three discrete data flows, minimally coupled:

**Index load (once per session).** `IndexProvider` calls `loadIndex()` which
1) reads a cached bundle from `localStorage`, 2) falls back to GitHub raw
(`taper-player-index/main/data/*.json`), 3) falls back to live paginated IA
advanced search through `invoke("ia_search")`. A cached load kicks off a
silent background revalidation against GitHub. When a fresher bundle is
fetched, it dispatches a `taper-player:index-updated` CustomEvent that any
interested code can subscribe to (current views simply pick up the new
state on next mount). `loadIndex` returns `{ shows, search, meta, source }`
where `search` is a MiniSearch instance built in-memory from `shows`.

**Show open (per navigation).** When the user lands on a `ShowView`,
`useEffect([showId])` calls `invoke("ia_metadata", { identifier })` through
the Rust proxy. The response is normalized by `normalizeMetadata` into
`{ id, title, creator, date, venue, notes, source, taper, lineage, mp3, flac }`
where `mp3`/`flac` are per-format `TrackFile[]` with pre-built download URLs.
Nothing is cached across shows beyond the browser's own HTTP cache.

**Playback (per play/queue action).** Play flows through one of two paths:
- From any `ShowList` (`onPlay`): `playShowFromIndex(engine, show)` invokes
  `ia_metadata`, normalizes, prefers MP3 over FLAC, and calls
  `engine.playShow(context, tracks)`.
- From `ShowView`: the tracklist already has `detail` loaded, so the play
  button and row double-clicks call `engine.playShow` /
  `engine.playTrackInShow` / `engine.queueShow` directly with the
  current format's tracks.

After the engine's queue changes, the `PlayerBar` updates from the shared
state via `usePlayer()`.

## 6. Build and packaging

`yarn build` is frontend-only: `tsc` (strict type check) + `vite build`
emits static assets into `dist/`. `yarn tauri dev` launches the full desktop
app; `yarn tauri build` produces platform-native bundles. The Rust side
uses `reqwest` with rustls-tls (no OpenSSL dependency) and ships only three
files: `ia.rs`, `lib.rs`, `main.rs`.

See [DEVELOPMENT.md](DEVELOPMENT.md) for setup details.
