# Backend (src-tauri/)

The Rust side is deliberately tiny. It exists to proxy archive.org so we
can hold a project-identifying `User-Agent`, enforce polite rate limits,
and retry transient failures. That's all. See
[../docs/DATA.md](../docs/DATA.md) §1 and
[../docs/DEVELOPMENT.md](../docs/DEVELOPMENT.md) §4 for the full picture.

## Files

- [src/main.rs](src/main.rs) → delegates to `taper_player_lib::run()`.
- [src/lib.rs](src/lib.rs) → Tauri builder; registers `IaClient` and the
  two commands.
- [src/ia.rs](src/ia.rs) → `IaClient`, `ia_search`, `ia_metadata`.
- [capabilities/default.json](capabilities/default.json) → `core:default`
  + `opener:default` on the `main` window.
- [tauri.conf.json](tauri.conf.json) → single window `main`, 1280×820,
  min 1024×640. `security.csp: null` for v0.1.
- [Cargo.toml](Cargo.toml) → `tauri`, `tauri-plugin-opener`, `reqwest`
  (rustls-tls, no OpenSSL), `tokio`, `serde`/`serde_json`.

## IPC surface (do not grow casually)

```rust
async fn ia_search(query: String, page: u32) -> Result<Value, String>;
async fn ia_metadata(identifier: String) -> Result<Value, String>;
```

Both return raw `serde_json::Value` — normalization lives in the
frontend ([../src/data/ia.ts](../src/data/ia.ts)), not here.

## Rules

- **Stay thin.** No audio pipeline, no cache, no DB, no disk writes.
  Persistence is `localStorage` in the webview.
- **Polite client contract:**
  - `User-Agent: TaperPlayer/0.1 (+https://github.com/mnemonica-ai/taper-player)`
  - 30-second request timeout
  - `Semaphore::new(4)` — max 4 in-flight requests to archive.org
  - 200 ms minimum gap between successive requests
  - 3 retries with 250 ms → 1 s → 4 s backoff on 429 / 503 / 5xx /
    network errors
- **Validate identifiers.** `ia_metadata` rejects empty strings and any
  `/` in the identifier before building the URL.
- **`rustls-tls` only.** No OpenSSL dependency. Don't swap features on
  `reqwest` without reason.
- **No new commands without a frontend caller.** Two is the whole
  surface for v0.1.

## Running + debugging

- `yarn tauri dev` — full app; Rust compiles ~2 min cold, incremental
  after.
- `RUST_LOG=taper_player_lib=debug yarn tauri dev` — see `log::debug!`
  output from `ia.rs`.
- `cargo check --manifest-path src-tauri/Cargo.toml` — fast Rust-side
  type check without rebuilding the app.
- 429s in the log are upstream IA throttling; the retry loop handles
  them.

## Release notes

`yarn tauri build` emits unsigned bundles for the host platform. Signing,
auto-update, and CI-driven GitHub Releases are v0.2+.
