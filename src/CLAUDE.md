# Frontend (src/)

React 19 + TypeScript SPA rendered inside the Tauri webview. See
[../docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) and
[../docs/UI.md](../docs/UI.md) for the full tour; this file is the short
version for anyone touching code under `src/`.

## Module map

- [App.tsx](App.tsx) → mounts `<AppShell />`.
- [AppShell.tsx](AppShell.tsx) → composes providers + TopBar + Sidebar +
  `<MainContent />` + `<PlayerBar />`.
- [MainContent.tsx](MainContent.tsx) → routes `nav.current` to a view.
- [nav.tsx](nav.tsx) → 15-line `{ stack, cursor }` router + search query.
- [browse/](browse/) → SearchView / ArtistsView / YearsView / VenuesView
  + shared `ShowList`, `helpers.ts`.
- [views/ShowView.tsx](views/ShowView.tsx) → full-page show detail.
- [data/](data/) → `types.ts`, `ia.ts` (IPC + normalizers),
  `index.ts` (loadIndex), `IndexContext.tsx`.
- [player/](player/) → `engine.ts`, `PlayerContext.tsx`, `PlayerBar.tsx`,
  `playShow.ts`.
- [ui/app.css](ui/app.css) → every style token and selector in the app.

## Conventions

- **Provider order is load-bearing:**
  `PlayerProvider → NavProvider → IndexProvider → Shell`. Don't reorder.
- **State mutations are method calls**, not dispatched actions.
  `engine.next()`, `nav.goToShow(id)`, `nav.setSearchQuery(q)`.
- **IPC is funneled through [data/ia.ts](data/ia.ts).** Components never
  call `invoke` directly.
- **Normalizers return `null` on missing data**, never throw. See
  `asString`, `parseRuntime`, `splitCoverage` in [data/ia.ts](data/ia.ts).
- **Search query is global nav state**, not per-view. `SearchView` reads
  it from `useNav()`.
- **MiniSearch runs in-memory**, rebuilt each load (cheap, ~tens of ms).
- **React 19 JSX transform:** `JSX.Element` is not global; import
  `ReactNode` / `ReactElement` from `"react"` when needed.
- **No component library.** Primitives like `.sp-btn`, `.sp-chip`,
  `.sp-show-row` are CSS-only in [ui/app.css](ui/app.css); consume by
  classname.
- **Inline SVG icons** live alongside the component. No icon deps.

## Player surface

- Single `AudioEngine` owns queue, context, transport. React reads via
  `useSyncExternalStore` with a **shallow-equal short-circuit** —
  returning the same snapshot skips the render. See
  [player/engine.ts](player/engine.ts) and [../docs/PLAYER.md](../docs/PLAYER.md).
- Only `loadAndPlay(index)` assigns `audio.src`. Keep it that way.
- `playShowFromIndex` ([player/playShow.ts](player/playShow.ts)) prefers
  MP3 and only falls back to FLAC if no MP3 derivatives exist.

## Index bootstrap

`IndexProvider` triggers `loadIndex()` once on mount:
`localStorage` → GitHub raw → live IA paginated search. Cached loads
kick off a silent revalidation and fire a
`taper-player:index-updated` CustomEvent on `window` when a newer bundle
lands. See [../docs/DATA.md](../docs/DATA.md).

## CSS rules

- Everything in [ui/app.css](ui/app.css). Tokens on `:root` (bg-*, fg-*,
  accent, radius-*, sans, shadow-lg).
- Classnames are kebab-case with `sp-` / `player-bar__` / `show-view__`
  prefixes as appropriate.
- `-webkit-app-region: drag` on the TopBar; interactive children opt
  back out with `no-drag`.
