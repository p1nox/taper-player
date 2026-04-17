# Taper Player — Technical Specification

**Status:** Draft v0.1 · **Last updated:** 2026-04-17 · **License:** MIT

Taper Player (working name: "Chicago Taper Guy Music Player") is an open-source,
cross-platform desktop music player dedicated to streaming the
[Aadam Jacobs Collection](https://archive.org/details/aadamjacobs) from the
Internet Archive. It wraps the Winamp 2 aesthetic around Spotify-style browsing
and search flows so the ~10,000-show collection becomes easy to explore, not
just to query.

This document is the v0.1 spec. It is deliberately scoped to describe the MVP
(player + library + search) and the architecture that MVP will extend into.
Anything marked "v2+" is explicitly out of scope for the first release.

---

## 1. Goals and non-goals

The primary goal is to give fans of the Aadam Jacobs Collection a dedicated,
nostalgic, low-friction way to listen to the archive. Secondary goals are to
enable discovery (random show, browse-by-artist/year/venue, global search)
and to do so without running any server infrastructure. The project is a fan
tribute, not an official part of the AJC project, and must remain a polite
consumer of Internet Archive bandwidth.

Explicit non-goals for v0.1 include: offline download/caching, custom skin
authoring, last.fm scrobbling, mobile apps, any write operations against
archive.org, any authentication or accounts, and any indexing of collections
other than `aadamjacobs`. These are tracked in the roadmap section and are
fair game for future versions, but are out of scope for the first release.

## 2. Key decisions (locked)

The architectural choices that drive the rest of this document are all
committed: Tauri with a React + TypeScript frontend as the application
framework; a Winamp-skinned shell with Spotify-style flows inside (Webamp for
the player surface plus a single custom Winamp-styled Browse window); a hybrid
metadata strategy with a GitHub-hosted index and live Internet Archive fallback;
MP3 VBR as the default streaming format with a per-show FLAC toggle; streaming
only (no offline cache in v1); an MVP scope of player + library + search with
nothing else; and Webamp's default Winamp 2 skin with one custom matching
Browse panel. The project will be MIT-licensed across two repositories:
`taper-player` for the app and `taper-player-index` for the metadata pipeline.

## 3. Repositories

### 3.1 `taper-player`

The application repo. Contains the Tauri shell, the Rust backend (HTTP proxy,
IPC commands), the React frontend, Webamp integration, the Browse window, and
all build/release configuration for macOS, Windows, and Linux. Directory
layout:

```
taper-player/
├── src/                   # React + TypeScript frontend
│   ├── App.tsx            # Mounts Webamp + Browse window
│   ├── webamp/            # Webamp integration glue
│   ├── browse/            # Browse window (search, artists, years, venues, show detail)
│   ├── data/              # Index loader, IA metadata client, cache layer
│   └── ui/                # Shared Winamp-styled primitives (title bar, beveled panels)
├── src-tauri/             # Rust side
│   ├── src/main.rs        # Tauri entrypoint + command registrations
│   ├── src/ia.rs          # archive.org HTTP proxy, retries, rate limiting
│   └── tauri.conf.json    # Tauri build + window config
├── public/
├── SPEC.md                # This document
├── README.md
├── LICENSE                # MIT
└── package.json
```

### 3.2 `taper-player-index`

The metadata repo. Contains a small Node script that pages through the
Internet Archive advanced search API, a GitHub Action that runs the script on
a daily schedule and commits the results, and the generated artifacts
themselves. Directory layout:

```
taper-player-index/
├── scripts/
│   ├── build-index.mjs    # Pulls IA, normalizes, writes JSON + search index
│   └── validate.mjs       # Schema check for the generated files
├── data/
│   ├── shows.json         # Flat array of all known shows (committed, ~3-5MB)
│   ├── shows.min.json     # Minified copy for runtime fetch
│   ├── search.index.json  # Prebuilt MiniSearch index
│   └── meta.json          # { generatedAt, count, schemaVersion }
├── .github/workflows/
│   └── build-index.yml    # Runs daily at 07:00 UTC
├── SCHEMA.md              # Documents shows.json schema
├── README.md
└── LICENSE                # MIT
```

The app fetches the three files in `data/` directly from
`https://raw.githubusercontent.com/<owner>/taper-player-index/main/data/`.
No GitHub Pages, no CDN in front — raw.githubusercontent.com is fine for
single-digit-MB files pulled once per session.

## 4. Data model

### 4.1 Show record (as stored in `shows.json`)

Each show is a flat object. Fields are derived from the IA advanced search
response plus light normalization:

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

`id` is the IA item identifier exactly as it appears in
`archive.org/details/<id>`. Never rewrite it — it's the stable key that maps
everything back to the live API. `creatorNormalized` is lowercase, stripped of
punctuation, and used for artist-facet grouping (so "R.E.M." and "REM" collapse
to the same artist). `formats` is the set of playable derivative types
available at the item level; the client uses it to decide whether to offer the
FLAC toggle. All other fields are best-effort from IA's metadata and may be
missing — the client must treat every field as optional.

### 4.2 Track record (fetched live from IA, not cached)

Track listings are pulled from the per-item metadata endpoint at play time,
never pre-committed to the repo. They change as volunteers update tagging,
and they're too voluminous to ship in the manifest. The relevant fields from
`https://archive.org/metadata/<id>` are the `files` array, which includes for
each file: `name`, `format` (`VBR MP3`, `Flac`, etc.), `length` (as a string
like `"03:42"` or seconds), `track` (track number), and `title` (track title).
The client filters to the preferred format (MP3 or FLAC), sorts by track
number, and builds a playable URL as
`https://archive.org/download/<id>/<name>`.

### 4.3 Search index

The build script produces a MiniSearch v6+ index over the fields `creator`,
`venue`, `city`, `year`, `title`, with `creator` weighted highest. The
serialized index is saved as `search.index.json`. The client deserializes it
at startup, mounts it in memory, and uses it for all search queries. No
server-side search, no IA queries on every keystroke.

## 5. Internet Archive API usage

Two endpoints cover everything this project needs. The first is advanced
search, used only by the index build script:

```
GET https://archive.org/advancedsearch.php
    ?q=collection:aadamjacobs
    &fl[]=identifier&fl[]=creator&fl[]=date&fl[]=venue
    &fl[]=coverage&fl[]=title&fl[]=format&fl[]=runtime
    &sort[]=date asc
    &rows=1000&page=N
    &output=json
```

The second is item metadata, used by the app at show-open time to get the
authoritative track list and file URLs:

```
GET https://archive.org/metadata/<identifier>
```

Both are unauthenticated and CORS-permissive, but the app still routes them
through the Rust backend for three reasons: a clean, project-identifying
`User-Agent` header; central retry/backoff logic with exponential delay on
429/503; and a single place to swap in a different backend later if needed.
The Rust proxy caps concurrency at 4 in-flight requests and adds a minimum
200ms delay between subsequent requests from the same client session. This is
conservative but friendly to IA's infrastructure.

## 6. Tauri backend (Rust)

The Rust side exists to do exactly three things: proxy archive.org requests,
enforce rate limiting, and bootstrap the webview. It should stay thin.

Two `#[tauri::command]` functions form the complete IPC surface for v0.1:

```rust
#[tauri::command]
async fn ia_metadata(identifier: String) -> Result<serde_json::Value, String>;

#[tauri::command]
async fn ia_search(query: String, page: u32) -> Result<serde_json::Value, String>;
```

`ia_metadata` proxies `https://archive.org/metadata/<id>` and returns the
parsed JSON body. `ia_search` proxies `advancedsearch.php` for the given
query and page. Both use `reqwest` with a shared client holding the
`User-Agent: TaperPlayer/0.1 (+https://github.com/<owner>/taper-player)`
header, a 30-second timeout, and a retry policy of up to 3 attempts with
250ms → 1s → 4s backoff on transient failures.

No database in v0.1. No local file writes other than Tauri's default logs.
Everything the app remembers between sessions lives in `localStorage`.

## 7. Frontend (React + TypeScript)

The frontend bootstraps in a single window and immediately opens Webamp and
the Browse window. Webamp is the authoritative audio pipeline — the React
app never plays audio directly, it only enqueues URLs onto Webamp's playlist.
This matters: Webamp owns EQ, volume, seek, visualizer, and skin rendering,
and reinventing any of that is not the job.

### 7.1 Webamp integration

Install `webamp` from npm. On startup, the app instantiates Webamp with no
initial tracks and renders it into a dedicated root element. The Winamp
windows (Main, Equalizer, Playlist) are positioned in the top-left quadrant
of the screen by default. Webamp exposes an API to enqueue tracks with
`webamp.appendTracks([{ metaData: { title, artist }, url }])` and to clear and
replace the playlist with `setTracksToPlay`. The Browse window calls these
functions when the user triggers playback.

Skin: ship Webamp's built-in default (classic Winamp 2 "Base 2.0" look).
`.wsz` custom skin support is a v2 feature. The visualizer is on by default.

### 7.2 Browse window

A second Tauri window (`browse`) of roughly 900×600 pixels, resizable, with
Winamp-styled chrome applied via CSS. The visual language matches the
default skin: dark gray backgrounds, beveled 2px borders with light-top /
dark-bottom highlight lines, title bar with the diagonal-gripper texture and
a title centered in a bitmap-style font (use a web font like "MS Sans Serif"
or a pixel-accurate replacement such as Ark Pixel or Pixelify Sans as a
licensed stand-in). Inside the window chrome, the content is a modern React
app with four views:

1. **Search.** Full-width text input at top. Live results as the user types,
   backed by MiniSearch. Results are rendered as a flat scrollable list of
   show rows (artist · date · venue), with a "Play" button per row.
2. **Artists.** Alphabetized list of `creatorNormalized` values, collapsed
   into display names. Click an artist to see their shows in chronological
   order.
3. **Years.** Grid of year buttons from 1984 to the most recent year in the
   index. Click a year to see all shows from that year.
4. **Venues.** Sortable by show count or name. Click a venue to see shows.

All four views route to the same **Show detail** overlay, which fetches live
IA metadata via `ia_metadata`, renders the tracklist, shows the format
toggle (MP3 default, FLAC if available), and has two buttons: "Play show"
(replace Webamp playlist) and "Add to queue" (append). The overlay also
shows the taper notes, source lineage, and venue/date in a compact sidebar.

### 7.3 Index loader and data layer

On app start, fetch in parallel:
`raw.githubusercontent.com/.../data/shows.min.json` and
`raw.githubusercontent.com/.../data/search.index.json`. Store both in memory.
Cache the parsed JSON strings in `localStorage` under
`taper-player:index:v1` with a timestamp. On subsequent launches, read from
`localStorage` first for instant startup, then revalidate in the background.
If the revalidation finds a newer index (per `meta.json.generatedAt`), swap
it in and emit an event to React components to re-render.

If the GitHub fetch fails entirely (offline, 404, CDN hiccup), fall back to
a minimal bootstrap query against IA's advanced search — paginated live,
shown to the user as "Loading from Internet Archive…" to explain the slower
startup.

## 8. The index pipeline

`taper-player-index/scripts/build-index.mjs` is a small Node 20 ES-modules
script. Its job is to produce `shows.json`, `shows.min.json`, `search.index.json`,
and `meta.json` from IA, and nothing else.

Pseudocode for the main loop:

```
let page = 1, all = []
while (true) {
  const r = await fetch(advancedsearch_url(page))
  const { response } = await r.json()
  if (!response.docs.length) break
  all.push(...response.docs.map(normalize))
  if (response.docs.length < 1000) break
  page += 1
}
writeFile('data/shows.json', JSON.stringify(all, null, 2))
writeFile('data/shows.min.json', JSON.stringify(all))
const idx = new MiniSearch({ fields: [...], storeFields: [...] })
idx.addAll(all)
writeFile('data/search.index.json', JSON.stringify(idx))
writeFile('data/meta.json', JSON.stringify({ generatedAt: now, count: all.length, schemaVersion: 1 }))
```

`normalize(doc)` handles the messy reality of IA metadata: `creator` may be
a string or an array, `date` may be `"1984"` or `"1984-07-12"` or missing,
`venue` sometimes lives in `coverage`, `runtime` is a string that needs
parsing into seconds. The function is the single place where all that
defensive logic lives, and it must never throw — missing fields map to `null`.

The GitHub Action runs daily at 07:00 UTC, executes the script, and if the
output differs from the committed copy, commits with the message
`chore: refresh index (N shows)`. Path filters keep the workflow from
running on unrelated commits.

## 9. Build, package, and distribute

Tauri handles all three targets with a single `cargo tauri build` invocation.
Release artifacts: `.dmg` for macOS (signed and notarized in v2+; unsigned is
fine for v0.1 beta users), `.msi` for Windows, and `.AppImage` + `.deb` for
Linux. All artifacts are attached to GitHub Releases; there's no separate
download site in v0.1.

The auto-updater is a v2 concern. For v0.1, the app checks once per session
for a newer GitHub release and surfaces a small "v0.2 available" link in the
About window.

## 10. Etiquette and attribution

The About window (accessible from a right-click menu on the Webamp main
window) must credit:

- Aadam Jacobs, for recording 10,000+ concerts and donating them.
- Brian Emerick and the volunteer digitization and cataloging team.
- The Internet Archive, for hosting the collection.
- The Webamp project by Jordan Eldredge, which makes the player UI possible.
- Links to aadamjacobscollection.org and the archive.org collection page.

The project should never present itself as official. Any user-facing copy
must make clear this is a fan-made tool that streams from the public IA
collection. The README repeats this.

On network behavior: the Rust proxy's `User-Agent` identifies the app and
links to its repo so IA operators can get in touch if something is
misbehaving. Concurrency is capped. Retries are bounded. The app does not
prefetch, warm caches, or do anything speculatively — it fetches show
metadata only when the user opens that show.

## 11. Roadmap

v0.1 ships the locked MVP: player, library (browse by artist/year/venue),
global search, show detail, MP3-default playback with FLAC toggle, default
Winamp skin, one custom Browse window. No offline, no favorites, no skin
loading, no scrobbling, no mobile.

v0.2 targets the features that didn't quite make v0.1 but are low-risk
additions: favorites (starred shows persisted in `localStorage`), a
"Surprise me" button that plays a random show, a "recently played" list,
and gapless playback within a show.

v0.3 opens the project up aesthetically with support for arbitrary `.wsz`
Winamp skins (Webamp handles this; it's mostly UI plumbing) and optionally
a bespoke "Taper" skin with cassette-tape motifs.

v0.4+ is where the heavier features live: offline download of individual
shows with user-managed storage, last.fm scrobbling, code-signed installers
with auto-update, and potentially a companion "today in AJC history" surface.

## 12. Open questions and risks

The biggest open question is coordination with the official AJC project.
Building independently is the current plan, but reaching out around v0.1
release to offer the tool for cross-promotion is low-cost and high-upside.

The biggest technical risk is IA API stability. If Internet Archive changes
their advanced search or metadata API format, both the index pipeline and
the live fallback need to adapt. Mitigation: the index script has explicit
schema validation, the Rust proxy never trusts the JSON shape, and the
frontend treats every field as optional. A breaking change should degrade
gracefully to "we can browse cached data but can't load new shows" rather
than crash.

The second technical risk is Webamp's long-term maintenance. The library is
excellent but maintained by a small team. If it goes dormant, the project
can vendor a pinned version and patch locally — it's MIT, so there's no
licensing obstacle.

The UX risk is that a Winamp-skinned Browse window for 10,000 shows may
feel cramped. If early users push back, the fallback is to allow the
Browse window to enter a "modern" mode on resize past a threshold — but
we should ship the pure-Winamp version first and see.

## 13. Acceptance criteria for v0.1

The MVP is done when all of the following are true: the app launches and
shows the Winamp main window with a valid default skin; the Browse window
opens and displays at least the "Artists", "Years", and "Venues" lists
populated from the real index; global search returns results within 100ms
on a mid-range laptop; opening a show fetches live IA metadata, displays a
tracklist, and "Play show" enqueues all tracks into Webamp and starts
playback; the FLAC toggle actually switches the derivative when available;
the About window displays the full credits block; and signed-or-not
installers exist for macOS, Windows, and Linux with a GitHub Release.

---

## Appendix A — References

- Aadam Jacobs Collection on Internet Archive: https://archive.org/details/aadamjacobs
- Internet Archive Metadata API: https://archive.org/developers/metadata.html
- Internet Archive Advanced Search: https://archive.org/advancedsearch.php
- Webamp: https://github.com/captbaritone/webamp
- Psysonic (reference project for Winamp + modern UX): https://github.com/Psychotoxical/psysonic
- Tauri: https://tauri.app
- MiniSearch: https://github.com/lucaong/minisearch

## Appendix B — Glossary

**AJC** — Aadam Jacobs Collection.
**LMA** — Live Music Archive, the IA parent collection.
**Etree** — The trading-community metadata convention IA inherits for live
recordings.
**Derivative** — IA's term for a re-encoded version of the master file
(e.g. VBR MP3 and OGG derivatives generated from a FLAC source).
**Taper** — A fan who records live shows, often discreetly; in this project,
specifically Aadam Jacobs.
