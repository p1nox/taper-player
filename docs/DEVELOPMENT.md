# Development

This doc covers what you need installed, how to run the app, how the
scripts are wired, and where the Tauri and Rust configuration lives.

## 1. Prerequisites

- **Node.js 18+** (project is tested on Node 20). Yarn classic (1.x) is
  the expected package manager; `yarn.lock` is committed.
- **Rust stable toolchain** (1.77+). Tauri 2 pulls its own `cargo`-driven
  build. On first build, `cargo` will download the crate dependencies into
  `src-tauri/target/`.
- **Platform build tools** as required by Tauri:
  - macOS: Xcode Command Line Tools (`xcode-select --install`).
  - Linux: `libwebkit2gtk-4.1-dev`, `libssl-dev`, `libgtk-3-dev`,
    `librsvg2-dev`, `libayatana-appindicator3-dev`.
  - Windows: MS Visual Studio C++ build tools + WebView2 (auto-installed
    on recent Windows 10/11).

See Tauri's [prerequisites guide](https://tauri.app/start/prerequisites/)
for an up-to-date list.

## 2. Install and run

```sh
yarn install          # installs React, MiniSearch, Tauri CLI, etc.
yarn tauri dev        # launches the native window, hot-reloads frontend
```

On first launch Rust will compile (~2 min cold). Subsequent runs are
incremental.

For a frontend-only smoke test (no native shell, no archive.org calls):

```sh
yarn dev              # Vite dev server at http://localhost:1420
```

The app expects the Tauri IPC to be available, so `ia_search` /
`ia_metadata` will fail in a plain-browser context. You'll see the splash
screen's "Loading…" state hang. For real testing, use `yarn tauri dev`.

## 3. Scripts

`package.json`:

| Script            | What it runs                                  |
|-------------------|-----------------------------------------------|
| `yarn dev`        | `vite` — frontend dev server on port 1420     |
| `yarn build`      | `tsc && vite build` — type-check then bundle  |
| `yarn preview`    | `vite preview` — serves the production bundle |
| `yarn tauri <cmd>`| Proxies to the Tauri CLI (`dev`, `build`, …)  |

`yarn build` is the fastest way to confirm the TypeScript compiles
cleanly (strict mode is on — see `tsconfig.json`). `yarn tauri build`
produces platform-native installers in `src-tauri/target/release/bundle`.

## 4. Tauri configuration

### `src-tauri/tauri.conf.json`

- **Single window** `main` at 1280 × 820, min 1024 × 640. `center: true`,
  `resizable: true`, `fullscreen: false`.
- `beforeDevCommand: yarn dev`, `devUrl: http://localhost:1420`,
  `beforeBuildCommand: yarn build`, `frontendDist: ../dist` — standard
  Tauri + Vite wiring.
- `security.csp: null` — CSP is disabled in v0.1 so media URLs on
  archive.org can be fetched freely by `<audio>`. Tightening this is on
  the roadmap; the proper form is an explicit `media-src` for
  `https://archive.org`.
- Bundle targets `all` (DMG/app on macOS, MSI/EXE on Windows, AppImage/deb
  on Linux). Icons referenced from `src-tauri/icons/`.

### `src-tauri/capabilities/default.json`

Grants the `main` window two permission sets:

```json
"permissions": ["core:default", "opener:default"]
```

`core:default` is the baseline Tauri IPC surface. `opener:default`
enables the opener plugin used for the archive.org link in the topbar
(anchor with `target="_blank"`).

### `src-tauri/Cargo.toml`

Lean dependency set:

- `tauri` 2.x (no extra features)
- `tauri-plugin-opener` 2.x
- `serde` + `serde_json` for IPC payloads
- `reqwest` 0.12 with `rustls-tls` + `gzip` + `json` (no OpenSSL)
- `tokio` with `sync`, `time`, `macros`, `rt-multi-thread`

### `src-tauri/src/lib.rs`

The Tauri builder:

```rust
tauri::Builder::default()
    .plugin(tauri_plugin_opener::init())
    .manage(IaClient::new())
    .invoke_handler(tauri::generate_handler![ia::ia_metadata, ia::ia_search])
    .run(tauri::generate_context!())
```

`main.rs` just delegates to `taper_player_lib::run()`.

## 5. TypeScript configuration

Strict mode is on. React 19 uses the new JSX transform, so
`JSX.Element` is not a global; import `ReactNode` / `ReactElement` from
`react` when you need those types (e.g. `AppShell.tsx` uses
`ReactNode` for the sidebar icon entries).

## 6. Code layout conventions

- **One provider per concern**, composed in `AppShell.tsx`
  (`PlayerProvider → NavProvider → IndexProvider → Shell`).
- **State mutations go through the provider's API**, not through
  dispatched actions. Engine mutations are method calls on `engine`;
  nav mutations are method calls on `useNav()`.
- **No IPC calls from React components directly.** All `invoke` usage is
  funneled through `src/data/ia.ts` (`iaSearch`, `iaMetadata`) so the
  response normalization stays in one place.
- **CSS lives in `src/ui/app.css`.** One file, design-token driven. Add
  new class selectors there rather than introducing per-component
  stylesheets; see [UI.md](UI.md).
- **Inline SVG over icon libraries.** Each component that needs an icon
  declares it locally. Keeps the bundle small and skips a dep.

## 7. Linting & testing

There's no ESLint or Prettier config committed in v0.1, and there is no
test runner. Correctness is enforced by TypeScript strict mode and by
manual smoke testing through `yarn tauri dev`. Adding Vitest for the pure
helpers (`normalizeMetadata`, `parseRuntime`, `splitCoverage`, nav stack
transitions) is an obvious v0.2 follow-up.

## 8. Debugging tips

- **Audio errors** — the engine writes to `state.error` on the HTML
  element's `error` event. Surface by inspecting `usePlayer().state.error`
  in the devtools or add a temporary `{state.error}` render in
  `PlayerBar`.
- **Show Rust logs** — run `RUST_LOG=taper_player_lib=debug yarn tauri dev`
  and add `log::debug!` calls in `ia.rs` to trace requests.
- **IA rate limits** — the proxy caps you at 4 concurrent / 200 ms-gap.
  If you see `archive.org HTTP 429`, it's upstream, not us. The retry
  loop will back off automatically.
- **Index revalidation** — after a cached load the engine re-fetches
  GitHub in the background; on a mismatched timestamp it fires a
  `taper-player:index-updated` CustomEvent on `window`. Listen for that
  event in the devtools console to confirm revalidation is happening.
- **Clear the cached index** — `localStorage.removeItem("taper-player:index:v1")`
  in devtools, then reload.

## 9. Release packaging

Not yet wired in v0.1. `yarn tauri build` produces unsigned artifacts; a
future task is to sign macOS and Windows builds, wire up
`tauri.conf.json`'s updater config, and post GitHub Releases from CI.
