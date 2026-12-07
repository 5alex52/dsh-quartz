# Releasing

Publishing is a deliberate act: a pushed `v<version>` tag (or a published
GitHub release, or a manual run of the workflow) starts
`.github/workflows/publish.yml`, which tests the package and publishes it to
npm. The version always comes from `package.json`, and the workflow skips a
version that npm already has.

The package is **`dsh-quartz`** and that name is the identity contract: the
manifest, the bundle row in `cordis.patch.yml`, the client registration id in
`client.js` (`window.__ModuleLoader__.load({ id: 'dsh-quartz' })`), the injected
stylesheet id (`dsh-quartz-style`), the profile directory
`~/.dsh/profiles/desktop/node_modules/dsh-quartz` and the settings store key
(`dsh-quartz.settings`) all move together or not at all. A patch row that names
a different id loads the Host half and never mounts the UI.

## One-time setup

1. **Create the repository and push.**

   ```bash
   git remote add origin git@github.com:5alex52/dsh-quartz.git
   git push -u origin main
   ```

2. **Publish the first version by hand.** Trusted publishing needs an existing
   package, so the first publish claims the name:

   ```bash
   npm login                # 2FA; never hand over a password or a token
   npm publish --access public
   ```

   `prepublishOnly` runs the tests, so a broken tree never reaches the registry.

3. **Configure trusted publishing.** On
   <https://www.npmjs.com/package/dsh-quartz> open **Settings → Trusted
   Publisher → GitHub Actions** and set:

   | Field | Value |
   | --- | --- |
   | Organization or user | `5alex52` |
   | Repository | `dsh-quartz` |
   | Workflow filename | `publish.yml` |
   | Environment | *(empty)* |

   After this, `.github/workflows/publish.yml` exchanges GitHub's OIDC token for
   a short-lived npm credential (`id-token: write`) and publishes with
   provenance. No long-lived npm token is needed.

4. **Push the tag — only now.** The annotated tag is prepared before the first
   publish and pushed after it, because a tag pushed first starts the workflow
   with nothing to publish and exits red:

   ```bash
   git push origin v<version>
   ```

5. **Optional fallback.** If the OIDC exchange ever starts failing, keep the
   granular token from step 2 in the `NPM_TOKEN` secret: the workflow falls back
   to it automatically, while a missing secret keeps the trusted-publishing
   path.

## Every release after that

1. Bump `version` in `package.json` and add the section to `CHANGELOG.md`.
2. Commit and tag the same commit; the tag must name the version:

   ```bash
   npm test
   git add -A
   git commit -m "chore: release <version>"
   git tag -a v<version> -m "v<version>"
   git push origin main --tags
   ```

3. Watch the **publish** workflow. It verifies that the tag matches
   `package.json`, runs `npm ci && npm test`, skips the version if it is
   already on npm, and publishes with `--provenance`.
4. Check the result:

   ```bash
   npm view dsh-quartz version
   npm view dsh-quartz dist-tags
   ```

   and confirm the provenance badge on the npm package page.

A tag that does not match `package.json` fails the workflow before publishing,
so a mistaken tag cannot ship a stale version.

## Local checks before tagging

```bash
npm ci
npm test
npm pack --dry-run     # inspect exactly what npm will upload
```

There is no build step: `index.js` and `client.js` are the published sources,
so what is committed is what ships. `npm pack --dry-run` must list `index.js`,
`client.js`, `cordis.patch.yml`, `locale/`, `docs/`, `assets/`,
`screenshots.json`, `icon.svg`, `README.md`, `README.ru.md`, `CHANGELOG.md`,
`LICENSE` and `package.json` — and nothing from `test/` or `.harness/`.

`docs/DETAIL.md` is not decoration: the plugin card reads it through
`locale/*.json` (`meta.detail`), so removing it from `files` empties the detail
page in Plugin Manager.

## The screenshot

`assets/window.png` is the hero image in both READMEs and is declared in
`screenshots.json` for the plugin storefront. It is a real capture of the
desktop window on a wallpaper — no mockup and no composited chrome — so it goes
stale when the shell's chrome changes. Retake it the same way:

1. Open a fresh Session in the desktop app (nothing private in frame).
2. Resize the window so the desktop is visible around it.
3. `screencapture -x -R <x>,<y>,<w>,<h> assets/window.png` over the window plus
   a margin of wallpaper.
4. Check that the wallpaper still shows through the sidebar and the reading
   area: that is the product.

## GitHub repository presentation

**Description** (GitHub → About):

> Liquid Glass for the DeepSeek Harness desktop window: translucent panes over
> the window's native vibrancy, lit edges and a frozen-grain finish.

**Topics** (GitHub → About → gears; 20 maximum):

`deepseek-harness`, `dsh`, `dsh-plugin`, `dsh-web`, `cordis`,
`cordis-plugin`, `theme`, `liquid-glass`, `glass`, `material`, `translucent`,
`vibrancy`, `macos`, `desktop`, `electron`, `ui`

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| The detail page is empty in Plugin Manager | `docs/` is missing from `files`; the locale `meta.detail` points at `docs/DETAIL.md`. |
| The UI never mounts, the Host still loads | The bundle row `name:` and the client `id` are not `dsh-quartz`. |
| `E403` "cannot publish over previously published version" | Bump `version` and tag again; npm never allows overwriting a version. |
| Tag/version mismatch error | The tag does not name the `package.json` version; retag the right commit. |
| OIDC exchange refused | Add the `NPM_TOKEN` secret; the workflow has a token fallback. |
| `npm` fails with `EPERM` on `~/.npm/_cacache` | Local file permissions, not the package: `sudo chown -R $(id -u):$(id -g) ~/.npm`. |