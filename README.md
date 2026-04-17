# Taper Player

A fan-made, open-source, Winamp-skinned desktop player for the
[Aadam Jacobs Collection](https://archive.org/details/aadamjacobs) on the
Internet Archive. Tauri + React + Webamp. See [SPEC.md](SPEC.md) for the full
v0.1 technical spec.

This is a fan tribute, not an official project. It streams public recordings
from archive.org and is unaffiliated with the AJC project.

## Architecture (short form)

- **Single integrated window** — Spotify-style left nav (Search / Artists /
  Years / Venues), main browse area, and Webamp pinned in a 290 px sidebar on
  the right. The entire chrome is styled to match Winamp 2 "Base 2.0".
- **Rust side** — a thin `reqwest`-based proxy to `archive.org` with a
  concurrency cap (4), 200 ms minimum inter-request gap, and retry/backoff on
  429/503/5xx.
- **Data** — the client fetches a prebuilt index (shows.min.json,
  search.index.json, meta.json) from
  `raw.githubusercontent.com/<owner>/taper-player-index/main/data`. If that
  repo is unavailable the app falls back to live paginated IA advanced search
  so development is self-contained. MiniSearch runs entirely in-memory.
- **Playback** — a `PlayerContext` owns the Webamp instance and exposes
  `play()` / `queue()`. The Show Detail overlay and quick-play buttons call
  those methods directly — Webamp owns the audio pipeline, EQ, visualizer,
  and skin rendering.

## Dev

```
yarn install
yarn tauri dev
```

`yarn build` runs `tsc` + `vite build` and is a quick way to smoke-test the
frontend without launching Tauri.

## License

MIT. See [LICENSE](LICENSE).
