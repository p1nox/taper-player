# Player

Playback is an HTML5 `<audio>` element wrapped by a single `AudioEngine`
class. The React UI subscribes to the engine via `useSyncExternalStore`
and dispatches all mutations as method calls on the engine. There is no
Webamp, no AudioContext, no custom decoder — the browser does the heavy
lifting and the engine does playlist management.

## 1. `AudioEngine` (`src/player/engine.ts`)

```ts
class AudioEngine {
  private audio: HTMLAudioElement;
  private state: EngineState;
  private listeners: Set<() => void>;

  subscribe(fn): () => void;
  getState(): EngineState;

  playShow(context, tracks);
  playTrackInShow(context, tracks, startIndex);
  queueShow(context, tracks);

  toggle(); play(); pause();
  next(); previous(); jumpTo(index);
  seek(sec); setVolume(v); toggleMute();
  setShuffle(on); setRepeat(mode); cycleRepeat();

  dispose();
}
```

### State shape

```ts
interface EngineState {
  queue: EngineTrack[];
  currentIndex: number;          // -1 when queue is empty
  isPlaying: boolean;
  isBuffering: boolean;
  positionSec: number;
  durationSec: number;
  volume: number;                // 0..1
  muted: boolean;
  shuffle: boolean;
  repeat: "off" | "one" | "all";
  error: string | null;
  context: { showId, showTitle } | null;
}

interface EngineTrack {
  id: string;                    // "<showId>::<index>"
  url: string;                   // archive.org/download/<id>/<name>
  title: string;
  artist: string;
  duration: number | null;       // seconds, or null if unknown up front
}
```

`context` is intentionally shallow: just enough to route the "Now playing"
click in the player bar back to the show page. It doesn't carry the full
`ShowDetail` because we don't want state duplication — if the user opens
the show while it plays, `ShowView` re-fetches fresh metadata anyway.

### Event wiring

On construction, the engine subscribes to every HTMLMediaElement event it
needs and updates state atomically:

| Event             | State change                                      |
|-------------------|---------------------------------------------------|
| `play`            | `isPlaying: true, error: null`                    |
| `pause`           | `isPlaying: false`                                |
| `waiting`         | `isBuffering: true`                               |
| `playing` / `canplay` | `isBuffering: false`                          |
| `timeupdate`      | `positionSec: audio.currentTime`                  |
| `durationchange`  | `durationSec: audio.duration` (if finite)         |
| `ended`           | `onEnded()` → repeat-one loops; otherwise `next()`|
| `error`           | `isPlaying: false, isBuffering: false, error: …`  |
| `volumechange`    | `{ volume, muted }`                               |

### Update protocol

`set(partial)` merges into `state`, does a **shallow equality check**, and
only notifies listeners if anything actually changed. That matters because
`useSyncExternalStore` uses reference identity on the snapshot: returning
the same object means React skips the render. The shallow check lets us
fire `timeupdate` 4×/sec without redundantly re-rendering unrelated UI
when the position floor hasn't changed — in practice the position does
change every tick, but shuffle/volume/etc. do not, and those separate
callers short-circuit cleanly.

### Queue operations

- **`playShow(context, tracks)`** replaces the queue wholesale, resets the
  context and `currentIndex`, then calls `loadAndPlay(0)`.
- **`playTrackInShow(context, tracks, i)`** same as `playShow` but starts
  at index `i` (clamped to the queue bounds).
- **`queueShow(context, tracks)`** appends to the existing queue,
  preserving the current context. If nothing is playing yet, it starts
  from the first appended track.

### Navigation

- **`next()`**: in shuffle mode picks a random index ≠ current; otherwise
  advances by 1. At the end of the queue, if `repeat === "all"` it wraps,
  otherwise it pauses and rewinds. Respects `repeat === "one"` at the
  `ended`-event level, not via `next()`.
- **`previous()`**: if we're more than 3 s into the current track,
  restarts it. Otherwise moves to the previous track. At the start of the
  queue, it just rewinds to zero.
- **`seek(sec)`**: clamped to `[0, duration]`; the state is updated
  synchronously so the scrubber doesn't flicker while the media element
  catches up.
- **`cycleRepeat()`**: rotates `off → all → one → off`.

### `loadAndPlay(index)` — the only audio-src mutation

Single place where `audio.src` is assigned, so there's exactly one path to
reason about for race conditions:

```
state.queue[index] → audio.src = track.url
                  → set({ currentIndex, durationSec: track.duration ?? 0,
                          positionSec: 0, error: null, isBuffering: true })
                  → audio.play().catch(() => set({ isBuffering: false }))
```

The `.catch` matters on macOS where autoplay is occasionally blocked; the
error event will fire too, but failing silently to `isBuffering: false`
keeps the UI out of a stuck-spinner state.

## 2. `PlayerContext` (`src/player/PlayerContext.tsx`)

A thin React wrapper that:

1. Creates the engine once per provider instance via a `useRef`.
2. Binds `subscribe` / `getState` once via `useMemo` so
   `useSyncExternalStore` sees stable references.
3. Calls `engine.dispose()` in the cleanup of its `useEffect`.
4. Exposes `{ state, engine }` through `usePlayer()`.

Everything mutating is done by calling `engine.<method>()` directly — the
context is read-mostly and the actions live on the engine itself.

## 3. `PlayerBar` (`src/player/PlayerBar.tsx`)

The always-visible bottom bar is a 3-column grid:

```
[cover | title / artist · show] [transport + scrubber] [volume]
```

Noteworthy bits:

- **Context click** — the artist/show line is a `<button>`; clicking it
  calls `onOpenContext(state.context.showId)` which `AppShell` wires to
  `nav.goToShow`. Disabled when there's no context or no handler.
- **Scrubber** — a 1D pointer-drag control. While dragging, a local
  `dragValue` overrides the displayed position so the fill doesn't yo-yo
  between the mouse and the engine's `timeupdate`; on `pointerup` the
  drag value commits via `onSeek` and local state clears back to `null`.
  Listeners are attached to `window` (not the element) so the drag keeps
  tracking when the pointer leaves the rail.
- **Buffering stripes** — when `state.isBuffering` is true, an animated
  `::after` strip is rendered over the rail (CSS-only).
- **Volume slider** — pointer-drag over a rail. Setting volume to > 0
  while muted automatically unmutes (handled inside the engine).
- **Icons** are inline SVG components at the bottom of the file:
  `PlayIcon`, `PauseIcon`, `PrevIcon`, `NextIcon`, `ShuffleIcon`,
  `RepeatIcon`, `RepeatOneIcon`, and four volume variants (high/mid/low/
  mute) picked by volume band. No icon library.

## 4. `playShowFromIndex` (`src/player/playShow.ts`)

The shared helper used everywhere a user can trigger playback from a
browse view (SearchView, ArtistsView, YearsView, VenuesView):

```ts
async function playShowFromIndex(engine, show) {
  const res = await iaMetadata(show.id);
  const detail = normalizeMetadata(show.id, res);
  const source = detail.mp3.length ? detail.mp3 : detail.flac;
  if (source.length === 0) return { played: false, trackCount: 0 };
  const tracks = source.map((t, i) => ({
    id: `${detail.id}::${i}`,
    url: t.url,
    title: t.title,
    artist: detail.creator ?? show.creator ?? "Unknown",
    duration: t.lengthSec,
  }));
  engine.playShow({ showId: detail.id, showTitle: detail.title }, tracks);
  return { played: true, trackCount: tracks.length };
}
```

It always prefers MP3 (VBR dedup is already done by `normalizeMetadata`)
and falls back to FLAC only if no MP3 derivatives exist. The caller
typically navigates to the show page simultaneously so the user sees the
tracklist populate while the first track buffers.

## 5. `ShowView` playback controls

`ShowView` has its own playback surface because it already has `detail`
loaded and can honor the per-show format toggle. Its big green play
button is context-aware:

- If the current engine context is this show and it's playing → pause.
- If the current engine context is this show and it's paused → resume.
- Otherwise → `engine.playShow(context, toEngineTracks(detail, format))`.

Double-clicking a row calls `engine.playTrackInShow(context, tracks, i)`.
The "Add to queue" button calls `engine.queueShow(context, tracks)` so the
user can cue up a show after the current one.

The tracklist highlights `currentIndex` with a green "▶" in the number
column when the engine context matches this show and the engine is
playing; the selector lives in `ShowView` because it's purely presentation
state derived from `engine.state.context.showId === showId`.

## 6. Known non-goals (v0.1)

- No gapless playback between tracks. HTMLAudioElement gaps are small but
  audible; a crossfade/overlap pass is on the v0.2 roadmap.
- No persistent "last played" restoration across sessions. The queue
  lives only in memory.
- No equalizer, visualizer, or crossfade controls. Those were Webamp
  features; we traded them for the integrated Spotify-style UX.
- No keyboard shortcuts beyond the browser default (space play/pause is
  not wired).
