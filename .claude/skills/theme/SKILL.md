---
name: theme
description: Add a new theme/skin to Taper Player or modify an existing one. Covers the two-file plumbing (ThemeContext + app.css), the token catalog, the components that need scoped overrides beyond tokens, and the design patterns already proven by the shipped skins. Use when the user says "add a theme", "create a skin", "new theme called X", "modify the vintage-1 theme", "tweak the dark theme colors", "make the Winamp skin more bevelled", or similar.
---

# Add or modify a theme

Themes are pure CSS driven by a `data-theme` attribute on `<html>`. State
lives in [../src/theme/ThemeContext.tsx](../src/theme/ThemeContext.tsx)
and styles live in [../src/ui/app.css](../src/ui/app.css). No other
files are involved — React components consume themes implicitly through
the token variables they already reference.

## Architecture recap

- `ThemeProvider` (outermost in [AppShell.tsx](../src/AppShell.tsx)) reads
  `localStorage["taper-player:theme"]`, defaults to `dark`, and calls
  `document.documentElement.setAttribute("data-theme", theme)` on every
  change.
- Each theme key maps to either the base `:root` block (dark) or a
  `:root[data-theme="<key>"]` override block at the end of `app.css`.
- Override blocks redefine the token CSS variables; components that
  reference tokens (most of them) flip automatically.
- Components with hardcoded colors/gradients need an explicit
  `[data-theme="<key>"] .selector { … }` override right after the token
  block.

## Files to touch

| Change | File |
|--------|------|
| New theme key, label, hint | [../src/theme/ThemeContext.tsx](../src/theme/ThemeContext.tsx) |
| Swatch preview in the switcher | [../src/ui/app.css](../src/ui/app.css) (search for `.sp-theme-swatch--dark`) |
| Tokens + selector overrides | [../src/ui/app.css](../src/ui/app.css) (end of file, after the last `/* Theme: … */` banner) |

Never touch `AppShell.tsx`, the TopBar, or any view component — the
switcher UI already lists whatever's in `THEMES`.

## Adding a new theme

1. **Register the key** in [../src/theme/ThemeContext.tsx](../src/theme/ThemeContext.tsx):
   - Add to the `ThemeKey` union.
   - Add an entry to `THEMES` with `key`, `label`, short `hint`.
   - Keep the key kebab-case, stable (users' `localStorage` survives).

2. **Add the swatch** in `app.css`. Search for `.sp-theme-swatch--dark`
   and add a sibling rule `.sp-theme-swatch--<key>` that sets the
   `background` (a `linear-gradient(135deg, …)` that hints at the theme
   palette) and an `::after` that paints the accent dot.

3. **Append the theme block** at the end of `app.css`, after the last
   existing `/* Theme: … */` banner. Structure:
   ```css
   /* ================================================================
      Theme: <Label>
      ================================================================ */

   :root[data-theme="<key>"] {
     /* Override any/all of the token catalog (see below). */
   }

   [data-theme="<key>"] .some-component { … }
   ```

4. **Verify**:
   - `yarn build` — type check + Vite build must pass.
   - `yarn tauri dev` and eyeball the switcher. Exercise: TopBar search,
     sidebar (hover + active), a show page (cover, play button, sidebar
     panel), the year card grid, the player bar (scrubber + volume +
     time), the About / Refresh dialogs, the kebab menu pop.

## Modifying an existing theme

Jump straight to the theme's override block at the end of `app.css` —
each one starts with a `/* Theme: <Label> */` banner. Edit tokens for
palette-wide changes, or the scoped `[data-theme="<key>"] .selector`
rules for component-specific tweaks. Run `yarn build` after.

If the user asks for a change that isn't theme-scoped (e.g. "make the
sidebar narrower" applied to all themes), edit the base rule, not a
theme block.

## Token catalog

These variables flip via `:root[data-theme="<key>"]`:

| Token | Purpose |
|-------|---------|
| `--bg-900` … `--bg-400` | Backgrounds, darkest → lightest. `--bg-900` is the app canvas; `--bg-700` is the sidebar; `--bg-500` is the active-row fill. |
| `--bg-hover`, `--bg-active` | Hover / pressed states. |
| `--fg`, `--fg-dim`, `--fg-muted` | Text: primary, de-emphasized, hints. |
| `--accent`, `--accent-hover`, `--accent-dim` | CTA color (play button, active items, progress fill). |
| `--border`, `--border-strong` | Thin separators vs. emphasized edges (Vintage I repurposes `--border-strong` as the yellow title-bar accent). |
| `--radius-sm/md/lg` | Corner radii. Set all to `0` for retro-sharp. |
| `--sans` | Font stack. |
| `--shadow-lg` | The big drop shadow behind dialogs. |

## Components that need scoped overrides

These rules have hardcoded colors or gradients the tokens can't reach.
If your new theme's palette contrasts with the Dark defaults, override
them explicitly under `[data-theme="<key>"] …`:

- `.sp-app__content` — main content gradient.
- `.sp-sidebar` — sidebar chrome (Vintage themes replace with gradients).
- `.show-view__header` — green-tinted header gradient on show pages.
- `.show-view__cover`, `.player-bar__cover` — cover placeholder fill.
- `.show-view__sidebar` — info panel chrome.
- `.sp-year-card`, `.sp-year-card:hover`, `.sp-year-card--active` — the
  year grid gradients.
- `.player-bar__play`, `.show-view__play` — CTA buttons (hardcoded white
  in Dark; Light and Vintages override).
- `.player-bar__track-rail::before`, `.player-bar__track-fill`,
  `.player-bar__volume-rail::before`, `.player-bar__volume-fill`,
  `.player-bar__track-handle` — the scrubber + volume slider.
- `.player-bar__buffering` — the striped buffering overlay.
- `.sp-tracklist__row:hover > td` — tracklist hover fill
  (`rgba(255,255,255,0.04)` on Dark).
- `.sp-app__content::-webkit-scrollbar-thumb` (and the two siblings) —
  scrollbar thumb color (hardcoded white-alpha on Dark; Light flips to
  black-alpha).
- `.about-overlay`, `.refresh-overlay` — modal backdrop opacity.
- `.about-dialog`, `.refresh-dialog`, `.sp-topbar__menu-pop` — dialog and
  popover chrome.

The shipped Vintage themes over-override a lot of buttons and lists to
get their distinct look — use them as references when designing a new
retro-ish theme.

## Proven design patterns

Pulled from the shipped themes; reach for these when the user wants a
specific vibe.

- **Retro-sharp chrome (Vintage I).** Zero-radius on everything,
  `border: 1px solid #000`, and a pair of inset shadows to fake a 3D
  bevel: `inset 1px 1px 0 rgba(255,255,255,.7), inset -1px -1px 0 rgba(40,40,60,.55)`.
  Invert the shadow directions on `:active` for pressed-in state.

- **Glossy Luna button (Vintage II).** Four-stop gradient with a sharp
  highlight break at ~48%–52% simulates the XP plastic look:
  ```css
  background: linear-gradient(180deg, #a8d4ff 0%, #5a9fe0 48%, #1f5aa8 52%, #2a6abc 100%);
  ```
  Pair with `inset 0 1px 0 rgba(255,255,255,.55)` for the top highlight.

- **LCD display.** Black inset panel + monospace font + colored text +
  `text-shadow: 0 0 4px <accent>`. Use for search boxes and time
  readouts when the theme wants a "digital" feel.

- **Title-bar double-line dividers (Vintage I).** `display: flex; gap: 8px`
  on the container, and `::before`/`::after` pseudo-elements with
  `flex: 1; height: 5px;` and a layered linear-gradient that paints two
  1-px horizontal lines.

- **Classic Windows selection bar.** `background: #0000c8; color: #fff`
  on active rows (sidebar item, group row, show row, tracklist row,
  menu item). Blue + white wins over fading to a different accent when
  the theme is trying to look OS-native.

## Verification checklist

- `yarn build` — no new TS errors; CSS bundle size increase is
  proportional to your overrides.
- `yarn tauri dev` and step through all four themes via the switcher.
  Confirm your theme reads correctly on: TopBar, sidebar, one SearchView
  row, one YearsView card, one ShowView (cover + play + sidebar +
  tracklist), player bar (all three regions), About dialog, Refresh
  dialog, kebab menu.
- Reload the app and confirm the selection persisted via
  `localStorage["taper-player:theme"]`.

## Hard rules (don't break these)

- All CSS stays in [../src/ui/app.css](../src/ui/app.css). No per-component
  stylesheets, no CSS-in-JS, no Tailwind.
- No React component changes when adding a theme — the switcher enumerates
  `THEMES` automatically.
- Keep `ThemeProvider` outermost in `AppShell.tsx`. Don't reorder the
  load-bearing `PlayerProvider → NavProvider → IndexProvider` trio.
- Don't rename existing theme keys casually — keys live in users'
  `localStorage`. If a rename is unavoidable, the fallback in
  `readStoredTheme()` will drop unknown keys back to `dark`, which is
  acceptable but worth flagging.
