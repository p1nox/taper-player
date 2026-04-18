---
name: regenerate-logo
description: Regenerate the app's OS/installer icons after the user replaces public/logo.png. Handles squaring the source image when needed and runs `tauri icon` to refresh every platform's icon set in src-tauri/icons/. Use when the user says "regenerate the icons/logo", "I updated the logo", "re-run tauri icon", or similar.
---

# Regenerate Logo

Rebuilds all platform icons under `src-tauri/icons/` from `public/logo.png`.
Runs after the user replaces `public/logo.png`. The in-app topbar logo reads
`public/logo.png` directly at runtime, so no frontend rebuild is needed for
that surface — this skill only handles the native-bundle icons.

## Steps

### 1. Check dimensions

`tauri icon` requires a perfectly square source. Check first:

```sh
sips -g pixelWidth -g pixelHeight public/logo.png
```

### 2. Produce a square source at `src-tauri/icons/source.png`

- **If already square:** copy directly.
  ```sh
  cp public/logo.png src-tauri/icons/source.png
  ```

- **If not square:** pad to `max(width, height)` with transparent borders
  (never crop or stretch — preserves the whole logo). Uses Pillow:

  ```sh
  python3 <<'EOF'
  from PIL import Image
  src = Image.open("public/logo.png").convert("RGBA")
  size = max(src.size)
  canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
  canvas.paste(src, ((size - src.width) // 2, (size - src.height) // 2), src)
  canvas.save("src-tauri/icons/source.png")
  EOF
  ```

  If Pillow isn't installed, install it via public PyPI (the user's default
  pip index is a private CodeArtifact that rejects unauthenticated pulls):

  ```sh
  pip3 install --user --break-system-packages -i https://pypi.org/simple Pillow
  ```

### 3. Regenerate every platform's icons

```sh
yarn tauri icon src-tauri/icons/source.png
```

This overwrites every file in `src-tauri/icons/` (macOS `icon.icns`,
Windows `icon.ico`, Linux PNGs, Windows Store tiles, plus iOS/Android
sets). All tracked in git, so `git checkout src-tauri/icons/` reverts
cleanly.

### 4. Tell the user how to verify

- `yarn tauri dev` **will not** show the new icon in Dock / App Switcher —
  dev mode skips bundling. See README "App icon in Dock / App Switcher".
- To verify on macOS:
  ```sh
  yarn tauri build
  open "src-tauri/target/release/bundle/macos/Taper Player.app"
  ```
- If Finder/Dock still shows the old icon after launching the `.app`,
  it's macOS's icon cache. Clear it with:
  ```sh
  sudo find /private/var/folders/ -name com.apple.iconservices -exec rm -rf {} \; 2>/dev/null
  killall Dock Finder
  ```

## Optional: remove white background

If the user's logo has a white background they want gone, do this
**before** step 1, on `public/logo.png`. Back up the original first so
the user can recover if the result clips too aggressively:

```sh
cp public/logo.png public/logo.original.png
python3 <<'EOF'
from PIL import Image, ImageChops
src = "public/logo.png"
img = Image.open(src).convert("RGBA")
r, g, b, a = img.split()
m = ImageChops.darker(ImageChops.darker(r, g), b)
low, high = 220, 240
table = [0 if v >= high else 255 if v <= low else int(255 * (high - v) / (high - low)) for v in range(256)]
new_a = m.point(table)
final_a = ImageChops.darker(a, new_a)
Image.merge("RGBA", (r, g, b, final_a)).save(src)
EOF
```

The logic: a pixel's "whiteness" is `min(R, G, B)`. Values ≥ 240 → fully
transparent, ≤ 220 → fully opaque, feathered in between. Preserves
anti-aliased edges. If results are haloed, tighten with `low, high =
200, 245`. If the logo itself is getting clipped, loosen with
`low, high = 230, 248`.

For tricky backgrounds (gradients, shadows, non-uniform fills) Pillow's
threshold approach won't work well. Suggest [remove.bg](https://remove.bg)
or [photopea.com](https://photopea.com) instead.

## Files this skill touches

- `public/logo.png` — only if the optional white-removal step is run;
  never modified otherwise.
- `src-tauri/icons/source.png` — padded/copied square source.
- `src-tauri/icons/*` — overwritten by `tauri icon`.

## Files this skill never touches

- `src-tauri/tauri.conf.json` — the `bundle.icon` list already points at
  `src-tauri/icons/icon.*`, no config change needed.
- Frontend code — the in-app logo reads `/logo.png` from Vite's
  `public/` at runtime.
