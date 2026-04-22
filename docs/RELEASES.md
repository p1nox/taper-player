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

## 2. Cutting a release

1. Bump the version in all three places so they stay in sync:
   - `package.json` → `"version"`
   - `src-tauri/Cargo.toml` → `[package] version`
   - `src-tauri/tauri.conf.json` → `"version"`
2. Commit and tag:
   ```sh
   git commit -am "v0.2.0"
   git tag v0.2.0
   git push && git push --tags
   ```
3. Watch the `Release` workflow under the repo's **Actions** tab. When all
   three matrix jobs are green, the draft Release shows up under
   **Releases**.
4. Review the attached artifacts (install at least one per OS if you can),
   edit the release notes, and click **Publish release**.

## 3. Manual dry runs

Trigger the workflow from the **Actions → Release → Run workflow** button
to build the current `HEAD` without publishing a tag. The resulting draft
Release is tagged `v<version>-<run-number>` (e.g. `v0.1.0-7`) so it can't
collide with a real release. Delete the draft when you're done.

## 4. Unsigned bundles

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

## 5. Troubleshooting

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
