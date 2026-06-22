# UI

The entire frontend is one layout with swappable themes.
All styles live in a single [`src/ui/app.css`](../src/ui/app.css); there
is no CSS-in-JS, no Tailwind, no utility classes. Classnames are plain
kebab-case with a `sp-` or `player-bar__` / `show-view__` prefix where it
helps.

## 1. Design tokens

Declared once on `:root` at the top of `app.css`. These are the Dark
(default) values; other themes override this same set inside
`:root[data-theme="X"]` blocks further down the file (see §9).

```css
--bg-900: #000000;  --bg-800: #0b0b0b;  --bg-700: #121212;
--bg-600: #181818;  --bg-500: #1f1f1f;  --bg-400: #2a2a2a;
--bg-hover: #242424; --bg-active: #2e2e2e;

--fg: #ffffff;
--fg-dim: #a7a7a7;
--fg-muted: #6a6a6a;

--accent: #1ed760;       /* green CTA */
--accent-hover: #1fdf64;
--accent-dim: #198a45;

--border: #2a2a2a;
--border-strong: #3a3a3a;

--radius-sm: 4px;  --radius-md: 8px;  --radius-lg: 12px;

--sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", Roboto,
        Helvetica, Arial, sans-serif;

--shadow-lg: 0 12px 36px rgba(0, 0, 0, 0.6);
```

Everything in the stylesheet references these variables. If you're
reskinning, start and end here.

Body defaults: theme-driven background (Dark by default), 14 px base,
`user-select: none` (with `text`-select re-enabled on `input`/`textarea`),
antialiased.

## 2. App grid

`AppShell.tsx` builds a two-level grid.

**Outer** (`.sp-app`): `grid-template-rows: 56px 1fr 88px` with a
`row-gap: 3px` — top bar, body, player bar, each separated by a thin
seam that paints through as the app background color.

**Body** (`.sp-app__body`): `grid-template-columns: 260px 1fr` — sidebar
on the left, rounded-corner content card on the right.

```
┌───────────────────────────── 56 px ──────────────────────────────┐
│  TopBar                                                          │
├── 260 px ──┬───────────────────────────────────────────────────── │
│            │                                                      │
│  Sidebar   │   MainContent (SearchView / ArtistsView / …)        │
│            │                                                      │
├────────────┴──────────────────────────────────────────────────────┤
│  PlayerBar (88 px, always visible)                                │
└───────────────────────────────────────────────────────────────────┘
```

The content card has a subtle gradient backdrop and is inset from the
sidebar via `margin` / `border-radius`, giving it a "floating panel"
feel. Custom webkit scrollbars are styled in `app.css` so the whole
app stays on-theme.

## 3. TopBar (`AppShell.tsx → TopBar`)

Three sections on a single row:

- **Left** — back / forward circular buttons. Both read
  `canBack` / `canForward` from `useNav()`; disabled styling uses
  `opacity: .4` and `cursor: not-allowed`.
- **Center** — home icon (goes to the search tab) + search pill. The input
  is `maxWidth: 580px`, `height: 40px`, `border-radius: 999px`, dark
  translucent. Typing auto-navigates to the search tab on first
  keystroke (via `goToTab("search")`) and writes to `searchQuery`. A small
  `×` clear button appears when the field is non-empty and refocuses the
  input.
- **Right** — three clusters, left to right:
  - A small (~10 px) `↗`-marked link to the archive.org collection page.
    It's deliberately tiny and `white-space: nowrap` so it always renders
    on one line next to the switcher + menu buttons. Opens in the default
    browser via the opener plugin.
  - **Theme switcher** (`ThemeSwitcher`) — circular icon button that
    opens a popover listing the four themes with a swatch + label + hint.
    Wired to `useTheme()`; selecting a theme writes to `localStorage` and
    flips `data-theme` on `<html>`.
  - **Options menu** (`TopBarMenu`) — the existing kebab trigger that
    opens Refresh collection / About.

The entire topbar declares `-webkit-app-region: drag` so the user can drag
the window by empty areas. Interactive elements declare
`-webkit-app-region: no-drag` so clicks still register.

The search input is focused on mount via `useEffect(() => inputRef.current?.focus(), [])`.

## 4. Sidebar (`AppShell.tsx → Sidebar`)

A 260-px dark panel with:

- **Brand** — "Your Library" label, muted.
- **Nav** — six items with icon + label + hint:
  - Search · "All shows"
  - Likes · "Favorites"
  - Recent · "Last 100 songs"
  - Artists · "By performer"
  - Years · "By recording year"
  - Venues · "By place"
  Each is a button; the active one gets a lighter background
  (`.sp-sidebar__item--active`) and slightly bolder label. The `activeTab`
  selector reads `current.tab` if the route is a tab, `null` otherwise —
  so when a show is open no sidebar item is highlighted.
- **Meta footer** — shows total count, index source
  (`localStorage` / `ia`), and the `generatedAt` date (just the
  `YYYY-MM-DD` slice). Only rendered when the index has loaded.

Icons are inline SVG (defined as JSX literals in the items array) so
there's no icon dependency and the colors track `currentColor`.

## 5. Main views

`MainContent.tsx` routes the current nav state to a view component.
While `index == null && !error`, it renders the splash panel with the
loading status string from `IndexProvider`. If `error != null`, it
renders an inline retry box.

### 5.1 `SearchView`

A simple layout: header (`"Browse shows"` or `"Results for “<q>”"`),
subtitle with `N of M shows`, then a `<ShowList />` of hits. Defaults to
the first 300 shows when the query is empty. Uses MiniSearch with
`{ prefix: true, fuzzy: 0.2 }`; results capped at 500.

### 5.2 `LikesView`

Local-only liked shows and liked tracks. Hearts on show rows and track rows
write to `localStorage`; the Likes view reads those IDs back and joins show
likes against the loaded index.

### 5.3 `HistoryView`

Local-only listening history, capped to the 100 most recent songs. The view
can replay a history entry directly and includes a clear-history action.

### 5.4 `ArtistsView`

A **split** layout (`.sp-view--split`): 280-px left pane + `1fr` right
pane.

- Left — alphabetized group rows, each showing display name and show
  count. Grouping key is `creatorNormalized`; the display name is picked
  by `displayArtist` as the most frequent non-normalized spelling within
  the group.
- Right — `<ShowList />` for the selected artist, date-ascending.

### 5.5 `YearsView`

A **stacked** layout: year-card grid at the top, then a `<ShowList />` for
the selected year below. Year cards are `.sp-year-card` tiles with a big
year number and a "N shows" subtitle; the active card highlights green.

### 5.6 `VenuesView`

Split layout (same shell as Artists). The left pane has a sort toggle
(`Count` / `Name` chips) driven by `useState<SortMode>` local to the view.
Venue keys are lowercased venue names, so `"Tut's"` and `"tut's"`
collapse.

### 5.7 `ShowView`

The only non-tab route. Full-page layout:

- **Header** — a 72-px placeholder "cover" (a concentric-circle SVG),
  "Show" kind label, title, and a dot-separated meta line
  (`creator · date · venue · N tracks, HH:MM:SS`).
- **Actions row** — 52-px circular green play button, "Add to queue"
  ghost button, MP3/FLAC chip toggle (FLAC disabled when `!hasFlac`),
  Back button.
- **Body** — 2-column grid: tracklist on the left, info sidebar on the
  right.
  - Tracklist (`.sp-tracklist` table) with columns `# | Title | Duration`.
    The number column shows `trackNumber` normally, `▶` when this row is
    the currently-playing track, and a play-triangle on row hover that
    plays the track on click. Double-click the row does the same.
  - Sidebar lists metadata fields (artist, date, venue, taper, source,
    lineage, notes) and a link back to `archive.org/details/<id>`. Only
    non-empty fields are rendered.

## 6. Shared list components

- **`<ShowList />`** (`src/browse/ShowList.tsx`) — the row list used by
  SearchView, ArtistsView, YearsView, VenuesView. Each row is a
  `<button>` with a small circular play indicator on the left; clicking
  the indicator plays the show (stops propagation), clicking the row
  opens it, double-clicking the row also plays it. Active row (matching
  `activeShowId`) gets green text.
- **`showRowLabel(show)`** (`src/browse/helpers.ts`) returns
  `{ primary, secondary }` where primary is the artist or title fallback
  and secondary is `"<date>  ·  <venue> · <city>"`.
- **`formatDuration(sec)`** (same file) prints `mm:ss` or `h:mm:ss`.

## 7. PlayerBar

Covered in [PLAYER.md](PLAYER.md). The CSS surface is a 3-column grid
pinned at 88 px with a top border. Transport icons live in a flex row,
scrubber stretches full-width below them, the volume slider hugs the
right edge.

## 8. Conventions

- **Themes are pure CSS.** See §9 for the catalog and the override
  strategy.
- **No CSS resets from packages.** The top of `app.css` does all the
  resetting we need (border-box, no body margin, overflow hidden on the
  body to keep the webview from scrolling).
- **SVG icons live next to the components that use them.** `PlayerBar.tsx`
  and `ShowView.tsx` inline their own SVG helpers.
- **No component library.** All primitives (`.sp-btn`, `.sp-chip`,
  `.sp-empty`, `.sp-group-row`, `.sp-show-row`, `.sp-tracklist`) are
  CSS-only; React components consume them by string classname. This keeps
  the dependency footprint tight and avoids learning-curve overhead for
  contributors.

## 9. Themes

The app ships with four themes, all pure CSS. `ThemeProvider` in
[../src/theme/ThemeContext.tsx](../src/theme/ThemeContext.tsx) owns the
current selection, applies it via `data-theme` on `<html>`, and persists
the choice to `localStorage` under `taper-player:theme`.

| Key | Label | Vibe |
|-----|-------|------|
| `dark` (default) | Dark | Black canvas, green CTA. |
| `light` | Light | Off-white surfaces, slightly darker green CTA. |
| `vintage-1` | Vintage I | Classic Winamp skin — navy panels with silver chrome buttons, zero-radius black borders, yellow double-line title-bar dividers, lime-green Arial labels, classic `#0000c8` selection bar, black LCD readouts for the search box and time. |
| `vintage-2` | Vintage II | Windows Media Player era — XP Luna-style blue gradients, glossy two-stop chrome buttons, amber Play button, cyan scrubber, Segoe/Tahoma font stack. |

### Authoring a new theme

1. Pick a `key` (kebab-case) and add it to `ThemeKey` + `THEMES` in
   `ThemeContext.tsx`. Add a matching swatch class
   `.sp-theme-swatch--<key>` to `app.css`.
2. Add a `:root[data-theme="<key>"] { … }` block that overrides whichever
   of the `--bg-*`, `--fg-*`, `--accent*`, `--border*`, `--radius-*`,
   `--sans`, and `--shadow-lg` tokens you need.
3. If any component CSS uses hardcoded colors or gradients the token
   overrides can't reach (e.g. `.sp-app__content`, `.show-view__header`,
   `.sp-year-card`, the scrubber rail), add scoped selector overrides
   under `[data-theme="<key>"] …`.
4. No JS or classname plumbing is required on individual components —
   everything hangs off the `data-theme` attribute on `<html>`.

The switcher button itself lives in the TopBar right cluster (see §3).
