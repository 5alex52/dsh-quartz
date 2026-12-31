# Changelog

## 0.4.4 — 2026-12-31

DSH 0.4 support. `engines.dsh` is now `^0.4.0-rc.2`; the old
`^0.3.0-rc.1` range made the plugin manager skip the bundle on
0.4.0-rc.2 with `incompatible-version`.

- No code changes: `ctx.theme.overrideTokens`, the `shell.overlay` and
  `settings.section` / `settings.section.icon` seats, the Client locale
  service and the client manifest injections all keep the same shape in 0.4.
- Verified on 0.4.0-rc.2: the bundle loads without a skip line, the shell gets
  `dsh-quartz-web` with its token layers, and the browser console stays empty.
  Tests: 40 cases.
- DSH 0.3.x is no longer admitted by the range.

## 0.4.3 — 2026-12-17

The Settings page now follows the app's language.

- **Why an English app showed Russian copy.** The plugin read the locale id from
  `getLocale().id`, but the DSH locale snapshot calls the field `active`; the
  lookup came back `undefined`, and the code fell back to `navigator.language`.
  A Russian browser therefore forced Russian copy regardless of the language
  selected in the app.
- **Translated through the Client locale service.** The Settings copy is
  registered as a dictionary owned by the plugin and read through the framework
  `t` seat, so the page title, labels and the section row follow the active app
  language and fall back to English for locales the plugin does not translate.
  The browser-language guess is gone. English is the default; Russian is used
  only when the app is set to Russian.
- **The section label switches without a reload.** The settings row carries the
  plugin's locale namespace, so a language change rerenders its label.
- The client manifest now injects `@deepseek-ai/dsh-client-locale`, the service
  the copy comes from. The lockfile was refreshed to match `package.json`.
- Tests: 40 cases, including app-locale-versus-browser-language and live
  switching.

## 0.4.2 — 2026-12-14

DSH 0.3 support. `engines.dsh` is now `^0.3.0-rc.1`; the old
`>=0.2.0-rc.1 <0.3.0-0` range made the plugin manager skip the bundle on
0.3.0-rc.1 with `incompatible-version`.

- No code changes: `ctx.theme.overrideTokens`, the `shell.overlay` and
  `settings.section` / `settings.section.icon` seats, and the client manifest
  all keep the same shape in 0.3.
- Verified on 0.3.0-rc.1: the bundle loads without a skip line, the shell gets
  `dsh-quartz-web` with its token layers, and the browser console stays empty.
  Tests: 38 cases.
- DSH 0.2.x is no longer admitted by the range.

## 0.4.1 — 2026-12-07

Same code as 0.4.0; this release exists to ship it the way the other plugins
ship.

- **Published by CI, with provenance.** The tag runs
  `.github/workflows/publish.yml`, which exchanges a GitHub OIDC token for a
  short-lived npm credential and attaches a provenance attestation. 0.4.0 was
  published by hand, before the trusted publisher was attached, so it carries
  none.
- **The repository now has the lockfile `npm ci` requires.** Both workflows
  called `npm ci` and died right after `setup-node`, because
  `package-lock.json` had never been committed. The package has no
  dependencies, so the file records only `engines` and the license.
- No code changes: the stylesheet, the client, the locale files and the tests
  are identical to 0.4.0. Tests: 38 cases.

## 0.4.0 — 2026-12-07

First public release: `dsh-quartz` on npm, with the source, the tests and the
release machinery in the open.

- **It installs like any other bundle.** `dsh plugin --profile desktop add
  dsh-quartz`, or from the repository, or from Plugin Manager. The detail page
  in Plugin Manager renders `docs/DETAIL.md`; the card's title and description
  ship in `locale/en.json` and `locale/ru.json`.
- **The README shows the product.** `assets/window.png` is a real capture of
  the desktop window on a wallpaper, not a mockup, and the two READMEs are the
  same document in two languages.
- **The visibility rules were desktop-only; now they are the whole product.**
  A browser tab used to get the finish and nothing else, so every plugin popover
  in a tab was still the translucent popup the desktop had just been cured of.
  A tab now gets the card families of the token layer — `layer-1`, `layer-2`,
  `overlay` and the three menu tokens — at full weight, and the 28px menu blur.
  Those are legibility, not material: a popover hangs over the conversation text
  either way. No ground token and no sidebar token is emitted there, so the
  page's own background is untouched and the density knob stays desktop-only.
- **A written contract with other plugins, and tests behind it.** The sheet may
  only target shipped tokens, shipped slots, or `.dsh-quartz-` boxes of its own:
  - a test scans the stylesheet for the class and attribute hooks of the plugins
    it was developed alongside and fails if any appears;
  - a test fails if any rule selecting a slot anchor or a shipped class carries
    `position`, `overflow`, `transform`, `filter`, `contain` or `will-change` —
    each of them can hand a plugin a containing block and eat its fixed popover,
    which is exactly how a working plugin disappeared in 0.3.0;
  - a test boots the plugin into an empty profile and asserts it installs the
    stylesheet, the finish, the marks and both settings slots with nothing else
    present. It needs no companion plugin, and a new one never requires an
    update here.
- The two seats that stack plugin rows over the conversation stay as they were:
  a dense local material plus a local ground token, which any plugin mounted in
  `shell.bottom` or `conversation.composer.dock` inherits without being named.
- Tests: 38 cases.

## 0.3.1

- **The quota strip stopped opening, and the 20px blur was the reason.** A
  `backdrop-filter` is not a cosmetic property: it makes the element a
  containing block for every descendant. The strip's card is `position: fixed`
  inside a 30px row with `overflow: hidden`, so blurring that row re-anchored
  the card to the row and then clipped it — pressing or hovering a cell did
  nothing visible at all. The two plugin seats (`shell.bottom`, the composer
  dock) now paint their dense material and do not blur it; at 0.94 density the
  blur bought nothing, and the containing block cost a plugin.
- A test now fails if any rule that selects a slot anchor or a shipped class
  blur carries a `backdrop-filter`, so this cannot come back through a tuning
  pass. Blur stays where the box is ours: menus and the settings controls.
- Tests: 35 cases.

## 0.3.0

- **Every popup was a veil, and it was our fault.** `--dsw-alias-bg-layer-1` and
  `-2` are not glass — they are the app's opaque cards, and *every* popover a
  plugin builds (quota strip, usage cards, run lists, previews) sits on one.
  Thinning them turned each popup into a see-through sheet with the transcript
  bleeding through, which reads as "all popups are blurred". They are
  near-opaque again (0.97 / 0.95) and no longer follow the density knob: a card's
  legibility cannot depend on how much wallpaper the ground shows.
- **Menus were never ours.** The shell paints its own popovers from
  `--dsw-specific-menu` under `--dsw-menu-backdrop-filter`, a family the plugin
  had left untouched — so its popovers were the only ones still stock. They are
  now the densest material (0.97, both palettes, fill + alias + group header
  together), and the blur drops from 40px to 28px: density is what hides a
  backdrop, radius only shapes the tint that is left.
- **Two seats that stack plugin rows over the conversation** — `shell.bottom`
  and the ambient composer dock — get their own dense material and a 20px blur,
  plus a local override of the ground token so a row that paints itself with
  `--dsw-alias-bg-base` lands on glass instead of on the transcript. Nothing is
  forced with `!important` on another plugin's content.
- **Settings moved where settings belong.** The floating panel and its footer
  button are gone: the page is now a section in the Settings dialog
  (`settings.section`, id `dsh-quartz`, with a matching nav icon), with a
  lead paragraph and three rows.
- **Removed**: the extra-blur knob (the window already blurs; a second radius
  could only smear what density did not hide) and the three weight presets (a
  slider with a number is the same choice, without a mode to be out of). A
  `blur` value left in an old store is ignored, not resurrected.
- **Controls are cut as glass**: the density and grain sliders are the shell's
  own range element with a translucent well, a lit top edge, the brand fill and
  a white knob with a real shadow; the finish switch is a well and a knob that
  travel; buttons are translucent sheets with a half-pixel edge, a lit top and a
  hover that brightens the sheet instead of painting a grey rectangle. Feedback
  is light, not colour, and Reduce Transparency swaps the sheets for solid
  module fills.
- Tests: 34 cases.

## 0.2.0

- **The sidebar was the surface that never changed.** On macOS the sidebar is
  not painted from `--dsw-specific-sidebar-fill`: it is
  `--dsw-specific-sidebar-tint` under a four-stop gradient of
  `--dsw-specific-sidebar-wash-*`. Overriding only the alias layer left it
  exactly as shipped — the thin, hazy column next to columns that did change.
  Both families are overridden now, and the wash gradient is retired, because a
  light translucent layer over another light one is what collapses legibility.
- **A "60% glass" that rendered as 84%.** The reading area is painted twice —
  the layout column and the conversation root inside it both fill with
  `--dsw-alias-bg-base` — so two layers of 0.6 composite to 0.84, and the main
  surface looked untouched while the single-layer sidebar looked far too thin.
  The token alpha is now solved backwards from the wanted result
  (`a = 1 - sqrt(1 - opacity)`), so the knob names what you see.
- **Defaults are thicker**: 0.88 effective in the reading area, 0.88 for the
  sidebar, 0.95 for popovers.
- **Settings**, live and without a reload: a Quartz button beside Settings in
  the sidebar foot opens a glass panel with three weight presets (thin /
  regular / thick), a density slider, grain, an opt-in extra blur, a
  sheen-and-edges switch and a reset. Values persist in
  `localStorage['dsh-quartz.settings']`; a corrupt or hand-edited store falls
  back to the shipped defaults, and out-of-range values are clamped.
- **Extra blur is opt-in** (default 0): the window's vibrancy already blurs, and
  an always-on `backdrop-filter` costs a compositing layer for nothing.
- The panel exists only in the desktop shell — every slider in a browser would
  be a control that changes nothing.
- Tests: 27 cases, including the sidebar token family, the stacking
  compensation, live recomposition through the real panel, persistence and
  hostile stored values.

## 0.1.1

- The plugin now identifies the shell it runs in before touching anything, and
  three shells get three different answers:
  - **Desktop window (Electron on macOS)** — unchanged: clear canvas, four
    translucent aliases, grain, sweep, lit edges.
  - **Browser tab** — the sweep and the lit edges still apply, but no background
    is touched: the canvas is never cleared and `overrideTokens` is never called.
    Browsers have no vibrancy behind the page, so thinning a fill there would
    reveal the browser's white instead of glass. The grain is dropped too: at
    this weight it is invisible on an opaque fill, and a full-viewport
    `soft-light` layer is a compositing cost with nothing to show for it.
  - **Phone or tablet**, including the DSH mobile app's WebView (which opens the
    host's own web version, so this plugin does load on the phone) — nothing is
    registered at all: no marks, no stylesheet, no tokens, no finish.
- The desktop path now needs two independent facts at once: the desktop
  preload's `data-platform="darwin"` and an `Electron/` user agent. Previously
  the OS marker alone decided, which a future host or a spoofed agent could
  satisfy on a device that has no material to reveal.
- Every rule is scoped to a class the plugin adds (`dsh-quartz-native`,
  `dsh-quartz-web`) instead of `html[data-platform='darwin']`, so the single
  background rule can only ever match the desktop window.
- Boot order fixed: the desktop preload writes `data-platform` on
  DOMContentLoaded, and a client plugin can mount while the document is still
  parsing. Reading the marker too early classified the desktop window as a
  browser and silently dropped the material; the plugin now waits for that one
  event when it is in a shell, and never waits in a browser.
- The decision is written to `<html data-dsh-quartz="native|web|mobile">`, so a
  phone without a console can be diagnosed too.
- Tests: 17 cases, including a phone, an iPad (Macintosh agent plus touch), a
  macOS browser, Electron on Windows, and a WebView-style spoof.

## 0.1.0

- First release. Translucent ground, cards, nested cards and overlays on macOS
  through four background alias tokens.
- Frozen grain, one specular sweep and lit pane edges.
- Near-solid material for Reduce Transparency and Increase Contrast.
- No-op outside the desktop shell.
