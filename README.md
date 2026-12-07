# dsh-quartz

[![npm](https://img.shields.io/npm/v/dsh-quartz?cacheSeconds=3600)](https://www.npmjs.com/package/dsh-quartz)
[![npm downloads](https://img.shields.io/npm/dm/dsh-quartz?cacheSeconds=3600)](https://www.npmjs.com/package/dsh-quartz)
[![license](https://img.shields.io/github/license/5alex52/dsh-quartz)](LICENSE)
[![ci](https://github.com/5alex52/dsh-quartz/actions/workflows/ci.yml/badge.svg)](https://github.com/5alex52/dsh-quartz/actions/workflows/ci.yml)
[![dsh](https://img.shields.io/badge/dsh-%3E%3D0.2.0--rc.1%20%3C0.3.0-4B5563)](https://github.com/deepseek-ai/deepseek-harness)
[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)


Liquid Glass material for the [DeepSeek Harness](https://github.com/deepseek-ai/dsh) desktop shell.

![The desktop window as one pane of glass: the wallpaper reads through the sidebar and the reading area, and every pane carries a lit top edge](assets/window.png)

The macOS window already sits on a system material — macOS vibrancy, active,
fully transparent window background. What you see instead of your desktop is
paint: the centre column, the right bar and the bottom row fill with an opaque
background alias. Quartz removes that opacity from four aliases and adds the
finish a material needs to read as glass, so the whole window becomes one pane.

- **Translucent panes** over the native blur — macOS really blurs the desktop
  behind the window; nothing here simulates it with a `backdrop-filter` or a
  wallpaper image inside the page.
- **Frozen grain** at ~2% so a blurred backdrop reads as material, not as a
  gradient band.
- **One specular sweep** and a **lit top edge** on every pane.
- **Hierarchy by weight**: ground → cards → nested cards → popovers, each
  denser than the one below.
- **Follows the system**: Reduce Transparency and Increase Contrast both switch
  the material to near-solid and drop the finish.
- **Knows where it is running.** The desktop window gets the full material; a
  browser tab gets the finish and the card materials but keeps every
  background; a phone gets nothing at all. See
  [Where it applies](#where-it-applies).

## Install

```sh
dsh plugin --profile desktop add dsh-quartz
```

or from a checkout:

```sh
dsh plugin --profile desktop add github:5alex52/dsh-quartz
```

Or install it as a bundle from Plugin Manager, then restart the app.

## Requirements

| Item | Value |
| --- | --- |
| DeepSeek Harness | `>= 0.2.0-rc.1 < 0.3.0-0` (`engines.dsh`, enforced at install) |
| Node | `>= 22` |
| Shell that gets the material | the desktop app on macOS — the window has to own native vibrancy |
| Browser tab | optional: gets the legibility half, its background stays exactly as shipped |
| Phone or tablet | loads and does nothing, by design |

## Settings

Quartz is a material, so it has three values, not a form: **Settings → Glass**
(a section in the settings dialog, with its own nav icon).

| Control | What it does |
| --- | --- |
| Density | The weight itself: the density you see in the reading area and on the sidebar |
| Grain | The frozen texture, 0–6% |
| Sheen & edges | The specular sweep and the lit rim |

Everything is live — no reload, no restart. Values persist in
`localStorage['dsh-quartz.settings']`; a corrupt or hand-edited store falls back
to the defaults, and out-of-range values are clamped rather than trusted.

**Density is what you see, not what the token says.** The reading area is
painted twice (the layout column and the conversation root inside it both fill
with `--dsw-alias-bg-base`), so the token alpha is solved backwards from the
setting: `a = 1 - sqrt(1 - density)`. A token of 0.6 would render as 0.84.

**There is no blur knob.** The window's vibrancy already blurs behind the page,
and a second radius on top of it can only smear what the density did not already
hide. Density is the lever for "the backdrop is too visible"; blur is not.

**Only the ground moves with the knob.** Cards, popovers and menus are
near-opaque on purpose (below), because their job is to carry text, not to show
what is behind them. The slider therefore cannot make a popup unreadable.

The section exists only in the desktop shell: in a browser every control would
change nothing.

## Where it applies

The DSH client half of this plugin loads in three very different places, and
only one of them owns a window the OS will frost. It decides once, then does
only what is true there.

| Shell | Background | Everything else |
| --- | --- | --- |
| Desktop window (Electron on macOS) | clear canvas, four translucent aliases | grain, sweep, lit edges |
| Browser tab (any OS) | **untouched** — the shipped opaque palette | sweep, lit edges, cards and menus at full weight |
| Phone or tablet, including the mobile app's WebView | **untouched** | nothing at all |

Why:

- A browser has no vibrancy behind the page. Clearing the canvas there would
  show the browser's own white, not glass — a regression, not a style. So the
  web shell keeps every background exactly as shipped.
- What a browser does get is the half of the token layer that is a legibility
  rule rather than a material: cards, floating overlays and menus at full
  weight. A popover in a tab sits over the same text it does in the window, and
  a see-through one is unreadable either way.
- The DSH mobile app opens the host's own web version in its WebView, so this
  plugin really does load on the phone. A phone has no material under it
  either, and a full-screen grain layer costs battery for a texture nobody can
  resolve at that size, so the plugin registers nothing whatsoever there.
- Reducing transparency and increasing contrast are honoured only where a
  material exists, because that is the only place they mean anything.

The desktop test needs two independent facts at once — `data-platform="darwin"`
(set by the desktop preload from `process.platform`, and by nothing else) and an
Electron user agent. Both, or the plugin treats the page as a browser. A phone
and a tablet are recognised first, by user agent and touch capability, so even a
WebView told to impersonate a desktop browser cannot reach the background.

## What it changes

Two token families carry the material. The alias layer paints the reading
columns, cards and popovers; the sidebar's own family paints the sidebar, which
macOS draws from a tint under a wash gradient rather than from the alias fill.

| Token | Surface | Token alpha | On screen |
| --- | --- | --- | --- |
| `--dsw-alias-bg-base` | centre column, right bar, conversation ground | 65% | 88% (painted twice) |
| `--dsw-specific-sidebar-tint` | sidebar, macOS | 88% | 88% |
| `--dsw-alias-bg-layer-1` | raised cards | 97% | opaque |
| `--dsw-alias-bg-layer-2` | nested cards and fields | 95% | opaque |
| `--dsw-specific-menu` (and its alias) | menus and popovers | 97% | opaque |
| `--dsw-alias-bg-overlay` | dialogs | 99% | opaque |
| `--dsw-specific-sidebar-wash-*` | the sidebar's fade gradient | `transparent` | retired |

Two of those families are worth a sentence each, because getting them wrong is
what made an earlier version look broken rather than subtle:

- **The layer tokens are not glass.** `--dsw-alias-bg-layer-1` and `-2` are the
  app's opaque cards, and every popover a plugin builds sits on one. Thinning
  them turns each popup into a see-through sheet with the conversation bleeding
  through — which reads as "all popups are blurred". They stay near-opaque.
- **Menus are their own family.** The shell paints its popovers from
  `--dsw-specific-menu` under `--dsw-menu-backdrop-filter`, not from the layer
  tokens. Overriding only the alias layer leaves every menu stock, so menus are
  densest of all (they carry nothing but text) and the blur drops to 28px.

`--dsh-quartz-dock` is separate from all of them: it is the local material the
two seats that stack plugin rows straight over the conversation (`shell.bottom`
and the ambient composer dock) draw their rows on, because there the ground's
translucency would put two texts on top of each other.

Nothing else in the palette moves: text, borders, states and accents stay as
shipped, so a DSH palette update cannot break the contrast. The values go
through `ctx.theme.overrideTokens`, which the theme service projects as inline
custom properties on `body` — no specificity war, no dependence on generated
class names.

The material — the ground, the sidebar, the density knob — is written **only in
the desktop window**. A browser tab still calls `overrideTokens`, with the card
families only: no `--dsw-alias-bg-base`, no sidebar tint, so its background is
the one the page shipped.

Why the base token is 65% and not 88%: the reading area is painted twice — the
layout column and the conversation root inside it both fill with that token — so
two layers of `a` composite to `1-(1-a)²`. The plugin solves the alpha backwards
from the setting you pick, which is why "60% glass" no longer renders as 84%.

## What it promises other plugins

This is a theme, and a theme that styles other people's components only gets to
exist if it is predictable about them. Four rules, each one covered by a test:

- **No plugin is named.** Every rule targets a shipped token, a shipped slot, or
  a `.dsh-quartz-` box of its own. There is no class, attribute or id belonging
  to another plugin anywhere in the stylesheet — including the two plugins it
  was developed against.
- **Nothing foreign is repositioned, hidden or clipped.** No `position`,
  `overflow`, `transform`, `filter`, `contain` or `will-change` is ever put on a
  slot anchor or a shipped class. Those properties decide whether a plugin's own
  popover resolves against the viewport or against an ancestor — and an
  ancestor with `overflow: hidden` then eats it. That mistake removed a working
  plugin once; now it fails a test.
- **Text surfaces are opaque enough to carry text.** Cards, nested cards,
  overlays and menus are near-solid in both shells, in both palettes, because
  popovers are where plugin text lives.
- **The two seats that stack plugin rows over the conversation** — `shell.bottom`
  and `conversation.composer.dock` — get a dense local material and a local
  ground token, so a row that paints itself with `--dsw-alias-bg-base` lands on
  material instead of on the transcript. Any plugin mounted there gets this for
  free; the rule does not know or care which one it is.

Nothing here requires another plugin to be installed, and nothing here needs to
be updated when one is added.

## Tuning

Use the settings page (see [Settings](#settings)). `client.js` still has the
constants behind it if you would rather edit the code:

```js
const DEFAULTS = { opacity: 0.88, grain: 0.018, finish: true }
```

`opacity` is the density you see in the reading area and on the sidebar; every
translucent surface is derived from it, and the opaque ones are not. `SOLID` is
the near-opaque set used for Reduce Transparency and Increase Contrast.

## Diagnosing

The plugin writes what it decided to `<html data-dsh-quartz="…">`, readable from
any shell, including a phone where no console is at hand:

| Value | Meaning |
| --- | --- |
| `native` | the desktop window — full material |
| `web` | a browser tab — finish and cards, backgrounds untouched |
| `mobile` | a phone or tablet — nothing applied |

No attribute at all means the plugin did not load in that page.

## Limits

- The material is the window's: full-screen, screenshots and remote views show
  the tint without the blur behind it.
- Pane edges match the shipped class suffix; a rename drops the edge and leaves
  the rest working.
- A component that paints its own opaque background wins over the tint — correct
  precedence, and the reason Quartz does not fight component paint.

## License

MIT
