# Releases

Cross-platform bundles (macOS `.dmg`, Windows `.msi`, Linux `.AppImage` +
`.deb`) are built by GitHub Actions on tag push and uploaded to a **draft**
GitHub Release for review before publishing.

## 1. How CI is wired

The workflow lives at
[.github/workflows/release.yml](../.github/workflows/release.yml) and is
built on [`tauri-apps/tauri-action`](https://github.com/tauri-apps/tauri-action).

- **Triggers:** `push` of any tag matching `v*`, plus manual
  `workflow_dispatch` for dry runs.
- **Matrix:** three runners in parallel —
  - `macos-latest` with `--target universal-apple-darwin`, installing both
    `aarch64-apple-darwin` and `x86_64-apple-darwin` Rust targets so one
    `.dmg` covers Apple Silicon and Intel.
  - `ubuntu-22.04` with the WebKitGTK / GTK / libayatana build deps
    installed via `apt`. Pinned to 22.04 because
    `libwebkit2gtk-4.1-dev` package names shift on 24.04.
  - `windows-latest`, no extra setup — WebView2 is already on the runner.
- **Caching:** `actions/setup-node` caches the yarn store,
  `swatinem/rust-cache` caches `src-tauri/target`. Cold builds take
  ~20–25 min; warm reruns ~8–12 min.
- **Output:** `tauri-action` creates a draft Release tagged with the
  pushed tag name and attaches every artifact bundled under
  `src-tauri/target/release/bundle/` from each runner.

## 2. Versioning — one source of truth

The app version lives in **`package.json` only**. Everything user-facing
derives from it:

- `tauri.conf.json` has `"version": "../package.json"`, so the bundle,
  installer, and `CFBundleShortVersionString` all read package.json.
- The About modal calls `getVersion()` at runtime — no hardcoded string.

Two numbers are intentionally **not** tied to package.json:

- `src-tauri/Cargo.toml` `[package] version` — this is the Rust *crate*
  version, not the app version. Nobody sees it; leave it. (`cargo set-version`
  syncs it if the mismatch bothers you.)
- The `User-Agent` in `src-tauri/src/ia.rs` — deliberately coarse
  (`TaperPlayer/0.1`). It identifies the app to archive.org; patch precision
  is noise. Bump only on a major/minor change.

## 3. Cutting a release — step by step

Tag-first. **Do not create the release in the GitHub UI** — a *draft* release
made in the UI does not push a git tag, so CI never runs; a *published* one
goes live empty for ~15 min until the build attaches binaries. Let CI build
the draft for you instead.

### Pre-flight (on a clean `main`)

1. `git status` is clean and you're on `main`, up to date with `origin`.
2. Smoke-test the build locally:
   ```sh
   yarn build                                          # tsc + vite
   cargo check --manifest-path src-tauri/Cargo.toml    # Rust type check
   ```
3. Open the app once (`yarn tauri dev`) and confirm playback works from a
   cold start — index loads and a show plays.
4. Have your release notes ready (see §3.1). Screenshots in `public/` current?

### Tag and build

5. Bump + tag in one step (creates the `v*` tag the workflow triggers on):
   ```sh
   yarn version --new-version 0.2.0
   git push --follow-tags
   ```
   (Or bump `package.json` by hand, commit, then
   `git tag v0.2.0 && git push --follow-tags`.)
6. Watch the **Actions → Release** run. Cold build ~20–25 min. When all three
   matrix jobs (macOS / Ubuntu / Windows) are green, a **draft** Release
   appears under **Releases** with every OS's artifacts attached.

### Verify and publish

7. Download at least one artifact per OS and confirm it launches (right-click
   → Open on macOS to clear Gatekeeper — see §5).
8. Confirm all expected files are attached: `.dmg` (macOS universal),
   `.msi` (Windows), `.AppImage` + `.deb` (Linux). Missing one OS → re-run
   that matrix job (§6).
9. Replace the canned draft body with your real release notes.
10. Click **Publish release**.

### Post-release

11. `git pull` so the local tag/refs match, and sanity-check the published
    release page renders correctly.
12. Bump `package.json` to the next dev version if you track one, otherwise
    you're done.

### 3.1 Release notes

Lead with the unsigned-install steps (most common first-launch confusion),
then features, then downloads. The v0.1.0 description is the template; keep the
"fan tribute / non-commercial / unaffiliated" line in every release.

## 4. Manual dry runs

Trigger the workflow from the **Actions → Release → Run workflow** button
to build the current `HEAD` without publishing a tag. The resulting draft
Release is tagged `v<version>-<run-number>` (e.g. `v0.1.0-7`) so it can't
collide with a real release. Delete the draft when you're done.

## 5. Unsigned bundles

Bundles in v0.1 are **unsigned**. On first launch:

- **macOS Gatekeeper:** right-click the `.app` → Open, or `xattr -d com.apple.quarantine "Taper Player.app"`.
- **Windows SmartScreen:** "More info → Run anyway".
- **Linux:** no warning; the `.AppImage` just runs (after `chmod +x`).

Signing is a v0.2+ task. It requires:

- **macOS:** Apple Developer ID certificate ($99/yr) + notarization via
  `xcrun notarytool`. `tauri-action` supports the full flow via the
  `APPLE_CERTIFICATE`, `APPLE_SIGNING_IDENTITY`, and
  `APPLE_ID`/`APPLE_PASSWORD`/`APPLE_TEAM_ID` secrets.
- **Windows:** Authenticode cert from a recognized CA (DigiCert, Sectigo,
  etc.) — cost varies, EV certs bypass SmartScreen immediately. Inject via
  `WINDOWS_CERTIFICATE` + `WINDOWS_CERTIFICATE_PASSWORD`.
- **Linux:** not required for `.AppImage` / `.deb`; optional GPG signing
  for apt repos.

## 6. Troubleshooting

**All three jobs fail on the `Build and release` step with a permissions
error.** The workflow needs `permissions: contents: write` on the job
(already set). If you forked the repo, GitHub may have defaulted the repo
to read-only token permissions — fix under **Settings → Actions → General
→ Workflow permissions**.

**Ubuntu job fails on `libwebkit2gtk-4.1-dev`.** GitHub rotated the
ubuntu-22.04 image and pulled a package. Usually resolves on the next
retry; if persistent, check Tauri's prerequisites page for the current
package list and update the `apt-get install` line.

**macOS universal build fails with "target not found".** The
`dtolnay/rust-toolchain` step did not install both targets. Confirm the
`rust-targets` matrix value is `aarch64-apple-darwin,x86_64-apple-darwin`
(comma-separated, no spaces).

**Windows build succeeds but no `.msi` is produced.** `tauri.conf.json`'s
`bundle.targets` must include `msi` (or `"all"`). Current config uses
`"all"`, so this should be fine; if it breaks, check that WiX is resolving
on the runner (Tauri bootstraps it automatically on first build).

**The draft Release exists but is missing one OS's artifacts.** One matrix
job failed silently (e.g. cache corruption). Re-run only the failed job
from the Actions UI — `tauri-action` will upload the new artifacts to the
existing draft.
