# Data layer

Everything the app knows about shows comes from the Rust-proxied Internet
Archive APIs. The app builds a local show index from archive.org's advanced
search endpoint, stores it in `localStorage`, and rebuilds an in-memory
MiniSearch instance on each launch.

## 1. The Rust proxy (`src-tauri/src/ia.rs`)

The Rust side exposes exactly two commands to the webview, both `async` and
both returning raw JSON (`serde_json::Value`):

```rust
#[tauri::command]
async fn ia_search(state: State<IaClient>, query: String, page: u32) -> Result<Value, String>;

#[tauri::command]
async fn ia_metadata(state: State<IaClient>, identifier: String) -> Result<Value, String>;
```

Shared infrastructure in [`IaClient`](../src-tauri/src/ia.rs):

- **Single `reqwest::Client`** built once with
  `User-Agent: TaperPlayer/0.1 (+https://github.com/p1nox/taper-player)`
  and a 30s timeout. rustls-tls avoids an OpenSSL build dependency.
- **Concurrency cap** via `tokio::sync::Semaphore::new(4)`. No more than
  four requests to archive.org are in flight at once, regardless of how
  many callers hit the command.
- **Minimum 200 ms gap** between successive requests, enforced by storing
  the last-request `Instant` in a `Mutex<Option<Instant>>` and sleeping the
  difference. Together with the semaphore, that caps burst traffic without
  throttling single sequential requests that are already slower than 200 ms.
- **Retry policy** of 3 attempts with 250 ms → 1 s → 4 s backoff. Retries
  on 429, 503, or any 5xx status, plus network errors (DNS/TLS/etc).
  Non-retryable HTTP errors bubble up as `Err("archive.org HTTP {code}")`.
- `ia_metadata` validates that the identifier is non-empty and contains no
  `/` before building the URL — a tiny but real defense against path-escape
  nonsense reaching archive.org.

`ia_search` is called when the local show index is missing or the user
chooses Refresh collection. Normal steady-state traffic after the index has
loaded is `ia_metadata` per show-open, one request per user navigation.

## 2. The data model (`src/data/types.ts`)

Two record shapes: the index row and the per-show detail. Every field that
could be missing from IA is typed as nullable — the normalizers never
throw, they emit `null`.

```ts
interface Show {                 // one normalized archive.org search row
  id: string;                    // IA identifier (stable key)
  creator: string | null;
  creatorNormalized: string;     // lowercase, punctuation stripped, max 64 chars
  date: string | null;           // "YYYY-MM-DD" or "YYYY"
  year: number | null;
  venue: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  title: string | null;
  formats: string[];             // ["VBR MP3", "Flac", "Ogg Vorbis", ...]
  lengthSec: number | null;
  taper: string | null;
  source: string | null;
  addedAt: string | null;
}

interface ShowDetail {           // built per-show-open, not persisted
  id, title, creator, date, venue, notes, source, taper, lineage,
  mp3: TrackFile[];              // sorted by track number, VBR preferred
  flac: TrackFile[];
  hasFlac: boolean;
}

interface TrackFile {
  name: string;                  // raw filename from IA
  title: string;                 // display title, falls back to stripped name
  trackNumber: number | null;
  format: string;                // "VBR MP3" / "Flac" / ...
  lengthSec: number | null;
  url: string;                   // https://archive.org/download/<id>/<name>
}
```

The `id` is the archive.org item identifier (the slug in
`archive.org/details/<id>`) and is the only stable key in the system.

## 3. Normalization (`src/data/ia.ts`)

IA's metadata is messy in ways that are individually small and collectively
painful. Every `asString` / `asStringList` / `parseRuntime` / `splitCoverage`
helper exists because a real-world show broke the naïve version.

- **`asString(v)`** collapses string-or-array-of-strings fields to a single
  string (first element for arrays), trims whitespace, and returns `null`
  for empty.
- **`asStringList(v)`** inverts that: always returns a `string[]`.
- **`normalizeCreator(raw)`** lowercases, strips everything outside
  `\p{L}\p{N}`, and truncates to 64 chars. `"R.E.M."` and `"REM"` both
  collapse to `"rem"`, which is what drives artist-facet grouping.
- **`parseRuntime(s)`** handles `"42"` (seconds), `"mm:ss"`, and
  `"hh:mm:ss"`; returns `null` on anything else.
- **`parseYear(date)`** extracts a leading 4-digit year, so
  `"1984"`/`"1984-07-12"` both yield `1984`.
- **`splitCoverage(cov)`** splits on `,` or `;` into
  `{ city, state, country }`. The field is inconsistently populated on IA.

For the per-show track list, `normalizeMetadata`:

1. Splits `files` into MP3 and FLAC sets by format.
2. **MP3 dedup by base name**: when both VBR and a fixed-bitrate MP3 exist
   for the same base filename, prefer VBR (per-show spec default). This is
   why `preferVbr` exists; IA typically ships both derivatives.
3. Builds URLs as
   `https://archive.org/download/<id>/<path-encoded-name>`. The name is
   split on `/` and each segment is `encodeURIComponent`-ed so subfolders
   in IA items are handled correctly without encoding the separator.
4. Sorts each list by `trackNumber`, then by filename as a tiebreaker.

## 4. Index load and cache (`src/data/index.ts`)

`loadIndex()` is the bootstrap routine called once by `IndexProvider`. It
tries two sources in order:

1. **localStorage** (`taper-player:index:v1`): an instant-open path. If a
   cached `StoredCache = { meta, shows, savedAt }` exists, it's returned
   immediately.
2. **Live IA** via `iaSearch("collection:aadamjacobs", page)`, paginated
   up to 50 pages of 1000 rows. Every page emits an `onProgress` update
   so the splash can say "Loading from Internet Archive… 3000 shows…".
   The result is synthesized into an `IndexMeta` and cached.

Refresh collection bypasses the cache, rebuilds the show index from live IA
search, writes the new cache, and reports added / removed / updated rows in
the refresh dialog.

Cache failures are swallowed: `writeCache` catches quota exceptions (private
browsing or full localStorage) and the next launch just re-fetches. There's
no version migration because the schema-versioned cache key changes if the
shape ever does.

## 5. MiniSearch index

MiniSearch v7 runs fully in-memory, rebuilt from the raw `shows` array on
each load (even for the cached path — it's cheap, a few tens of
milliseconds for ~10k docs).

Configuration:

```ts
fields: ["creator", "venue", "city", "title", "year"]
storeFields: ["id", "creator", "creatorNormalized", "date", "year",
              "venue", "city", "state", "title", "formats", "lengthSec"]
searchOptions: { boost: { creator: 3, venue: 1.5, city: 1.2 },
                 prefix: true, fuzzy: 0.2 }
extractField: (doc, field) => v == null ? "" : String(v)
```

`extractField` exists because some stored fields are arrays (`formats`) or
numbers (`year`, `lengthSec`) and the default extractor chokes. Coercing
everything to a string is blunt but correct.

`SearchView` calls `index.search.search(query, { prefix: true, fuzzy: 0.2 })`
on every keystroke (cheap; no debouncing), then maps the hits back to
`Show` objects via an id lookup. Results are capped at 500 and the empty
query shows the first 300 rows as a browsable default.

## 6. Single-repo launch model

The launch build keeps the show index inside the desktop app's local cache.
That leaves one public repo to share, one release surface to maintain, and no
extra static-data publishing workflow.

## 7. Why no Rust-side cache

We deliberately kept persistence to the browser's `localStorage`. The only
state worth persisting across sessions is the shows index, and it's already
idempotent by `meta.generatedAt`. The HTTP cache handles per-show metadata
re-fetches at navigation speed. Adding a Rust cache would mean defining a
schema, a cache directory, eviction policy, and platform-specific paths —
real work for no current benefit.
