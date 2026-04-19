# Taper Player — Claude Code brief

Fan-made desktop player for the [Aadam Jacobs Collection](https://archive.org/details/aadamjacobs)
on archive.org. **Tauri 2 + React 19 + TypeScript**, Spotify-style UI, HTML5
`<audio>` engine. This is a fan tribute, unaffiliated with AJC.

## Commands

| Task | Command |
|------|---------|
| Run desktop app (dev) | `yarn tauri dev` |
| Frontend-only smoke test | `yarn build` (= `tsc && vite build`) |
| Frontend dev server only | `yarn dev` (IPC calls will fail — splash hangs) |
| Native build | `yarn tauri build` |
| Rust-side type check | `cargo check --manifest-path src-tauri/Cargo.toml` |

No test runner and no ESLint config in v0.1. Correctness is enforced by
`tsc --strict` and manual smoke via `yarn tauri dev`.

## Architecture at a glance

- Single Tauri window, React SPA in the webview, thin Rust side that only
  proxies archive.org (rate-limited, retried, User-Agent tagged).
- Providers compose in [src/AppShell.tsx](src/AppShell.tsx) in this order
  and the order matters:
  `PlayerProvider → NavProvider → IndexProvider → Shell`.
- Two IPC commands only: `ia_search`, `ia_metadata`
  ([src-tauri/src/ia.rs](src-tauri/src/ia.rs)).
- Index loads cache → GitHub raw → live IA, in that order, once per
  session ([src/data/index.ts](src/data/index.ts)).

## Hard rules

- **No `invoke` from React components directly.** All IPC goes through
  [src/data/ia.ts](src/data/ia.ts) so normalizers stay in one place.
- **All CSS lives in [src/ui/app.css](src/ui/app.css).** No CSS-in-JS,
  no Tailwind, no per-component stylesheets. Design tokens on `:root`.
- **Inline SVG, no icon libraries.** Icons live next to the component
  that uses them.
- **Only one place assigns `audio.src`:** `AudioEngine.loadAndPlay`
  in [src/player/engine.ts](src/player/engine.ts). Don't add a second.
- **Normalizers never throw — they return `null`.** Every IA field is
  treated as optional.
- **The Rust side stays thin.** No audio pipeline, no cache, no DB, no
  file writes beyond Tauri default logs. Persistence is `localStorage`.
- **Themes are pure CSS.** New themes extend
  [src/ui/app.css](src/ui/app.css) with a `:root[data-theme="X"]` token
  override block and optional component selector tweaks. Theme state is
  owned by `ThemeProvider` in [src/theme/ThemeContext.tsx](src/theme/ThemeContext.tsx)
  and persisted in `localStorage`. Ships with `dark` (default), `light`,
  `vintage-1` (Winamp-style), and `vintage-2` (Windows Media Player-style).

## Where to read more

| Doc | What's in it |
|-----|--------------|
| [docs/SPEC.md](docs/SPEC.md) | v0.1 product spec, goals, acceptance, roadmap. |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Directory layout, provider composition, data flows. |
| [docs/DATA.md](docs/DATA.md) | IA proxy, normalizers, MiniSearch, cache. |
| [docs/PLAYER.md](docs/PLAYER.md) | `AudioEngine` state machine, PlayerBar, play-show flow. |
| [docs/UI.md](docs/UI.md) | Design tokens, layout grid, view-by-view tour. |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Setup, scripts, Tauri/Cargo config, debugging. |

When a rule in this file conflicts with a doc, the doc wins — update this
brief to match.
