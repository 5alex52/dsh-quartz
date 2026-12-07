# Quartz

Liquid Glass material for the DeepSeek Harness desktop shell.

The macOS window already carries a system material — it is created with
`vibrancy: "sidebar"`, `visualEffectState: "active"` and a fully transparent
background colour, and the shipped stylesheet keeps the page canvas clear on
`data-platform="darwin"`. What you see instead of your desktop is paint: the
centre column, the right bar and the bottom row each fill with an opaque
background alias.

Quartz takes the opacity out of four background aliases and puts a finish on
top, so the window reads as one piece of glass instead of a screenshot of one.

## What changes

Four token families, in both palettes, through the theme service's override
layer (inline custom properties — no stylesheet specificity, no hashed class
names):

| Token | Surface | Alpha | Role |
| --- | --- | --- | --- |
| `--dsw-alias-bg-base` | window ground, centre column, right bar | `1-sqrt(1-density)` (65% at the default) | the only real glass |
| `--dsw-specific-sidebar-tint` | sidebar, macOS | density (88%) | one material, painted once |
| `--dsw-alias-bg-layer-1` / `-2` | raised and nested cards, plugin popovers | 97% / 95% | opaque with a whisper of backdrop |
| `--dsw-specific-menu`, `--dsw-menu-surface-fill`, `--dsw-alias-menu-group-header-fill` | menus and popovers | 97% | densest: text is the only content |
| `--dsw-alias-bg-overlay` | dialogs | 99% | opaque |

The layer and menu families do **not** follow the density knob. They are the
surfaces that carry text, and thinning them is what turns a plugin's popover
into a veil with the conversation behind it. A previous version made them
translucent and every popup in the app looked smeared; that is the failure this
table now prevents.

Menus are a family the shell never paints from the layer tokens: it uses
`--dsw-specific-menu` under `--dsw-menu-backdrop-filter`. Overriding only the
aliases left every shipped menu stock, so the material owns both, and the blur
drops from 40px to 28px — density hides the backdrop, radius only shapes the
tint that is left.

Two seats take arbitrary plugin rows and put them straight over the
conversation: `shell.bottom` (below all three columns) and
`conversation.composer.dock` (ambient entries under the composer card). Their
slot anchor is `display: contents`, so each entry's root is a direct child;
those children get a dense local material and a local override of
`--dsw-alias-bg-base` so a row that paints itself with the ground token lands on
glass. No `!important` is used on another plugin's content.

Those two rules paint; they do not blur, and that is a correctness constraint
rather than a taste one. A `backdrop-filter` makes its element a containing
block for every descendant, so a plugin's `position: fixed` popover stops
resolving against the viewport and starts resolving against the row — and the
row usually clips it. `dsh-quota-strip` mounts its card `position: fixed` inside
a 30px strip with `overflow: hidden`: blurring that strip re-anchored the card
to the strip and clipped it, so pressing a cell looked like a dead button. A
sheet that styles other people's components cannot know what they position, so
blur is only ever applied to boxes this plugin owns.

Everything else — text, borders, states, accents — stays exactly as shipped,
which is why a palette update cannot make this material illegible.

On top of the tint:

- **Frozen grain.** A repeated tile of desaturated fractal noise at 2.2% (1.8%
  in dark), blended `soft-light`. Blurred backdrops band and smear; a grain
  makes the surface read as a material rather than as a gradient.
- **One specular sweep.** A single soft diagonal highlight at 5% (3.5% dark):
  the light source that Liquid Glass implies, without a second shadow.
- **A lit edge.** A one-pixel inner highlight along the top of the window and
  along the top of each pane.
- **Hierarchy by weight.** The ground takes the knob, the sidebar sits above
  it, cards are opaque with a whisper of backdrop, and menus are densest so
  text never floats on the desktop. No two translucent layers stack into a
  dense pile.

## Where it applies

The client half loads in every DSH web client, and they are not interchangeable:
the desktop window owns a frosted window, a browser tab has nothing behind the
page, and the mobile app opens the host's own web version inside a WebView — so
this plugin does run on a phone. It classifies once, before registering
anything, and then does only what is true there.

| Mode | Recognised by | Background | Finish |
| --- | --- | --- | --- |
| `native` | `data-platform="darwin"` **and** `Electron/` in the agent | clear canvas, four translucent aliases | yes |
| `web` | everything else | never touched (cards only, never the ground) | sweep + edges (no grain) |
| `mobile` | phone or tablet agent, or a touch screen behind a Macintosh agent | never touched | no |

The order is deliberate. Mobile is tested first so that a WebView impersonating
a desktop browser still cannot reach a background; `native` then needs two
independent facts, one from the desktop preload and one from the engine, so a
page cannot claim the material by setting an attribute. `data-platform` is
written by `markDocumentPlatform()` in the desktop preload from
`process.platform` and by nothing else, and the shell only builds a transparent
window in its macOS branch (the Windows branch passes an opaque
`backgroundColor`).

A browser keeps every background because clearing the canvas there reveals the
browser's white, not vibrancy — a regression dressed as a style. It still gets
the non-background half of the language: lit pane edges, sweep, and the card
families of the token layer (`layer-1`, `layer-2`, `overlay`, and the three menu
tokens) at full weight. Those are a legibility rule rather than a material: a
popover in a tab hangs over the same conversation text it does in the window,
and the tab's own page is what would need to show through — not the transcript.
No ground and no sidebar token is emitted there, so the density knob stays
meaningless in a tab and the settings section stays desktop-only. A phone gets
nothing at all: no material to reveal, and a full-screen grain layer costs
battery for a texture that cannot resolve at that scale.

## Accessibility

- **Reduce Transparency** (`prefers-reduced-transparency: reduce`): every
  surface goes near-solid and the finish is dropped, because the OS flattens
  its material to solid grey anyway. The settings controls swap their
  translucent sheets for solid module fills.
- **Increase Contrast** (`prefers-contrast: more`): the same near-solid layer,
  so text keeps its ratio against a busy background.
- **Reduced motion**: nothing moves at any time; the plugin adds no animation.

## The sidebar is not an alias

The columns read `--dsw-alias-bg-base`. The sidebar does not: on macOS the
layout paints it as `--dsw-specific-sidebar-tint` under a four-stop gradient of
`--dsw-specific-sidebar-wash-top`, `-top-clear`, `-bottom-clear` and
`-bottom`. Overriding only the alias family leaves that column exactly as it
shipped — one translucent tint under a second translucent gradient — which is
both why it stayed see-through when everything else changed and why the result
read as haze rather than material. Both families are overridden, the wash is
retired to `transparent`, and the column is one layer.

## Two layers, one number

The reading area is painted twice: the layout column fills with
`--dsw-alias-bg-base` and the conversation root inside it fills with the same
token. Two layers of alpha `a` composite to `1-(1-a)²`, so a token of 0.6 shows
up as 0.84 — the surface looks untouched while the single-layer sidebar looks
far too thin. The token alpha is therefore solved backwards from the setting
(`a = 1-sqrt(1-opacity)`), and surfaces painted once take the setting as it is.
`stacked()` in `client.js` is that function.

## Tuning

Settings → Glass is the supported way: density, grain, and a sheen-and-edges
switch, all live. Values persist in `localStorage['dsh-quartz.settings']` and
are clamped on read, so a hand-edited store cannot produce an unreadable
material. A `blur` value left by 0.2.x is ignored rather than resurrected.

In code, `DEFAULTS` at the top of `client.js` is the same constant the page
starts from, `alphas()` is the whole weight axis, and `SOLID` is the
near-opaque set for the accessibility switches. A locally linked install picks
up edits on reload.

The page is a list slot (`settings.section`, id `dsh-quartz`) with a matching
`settings.section.icon`; the shell renders it in the settings dialog's options
column, so the plugin never draws a floating panel or a sidebar button. It is
registered only in the desktop shell — in a browser every control would change
nothing.

## The contract with other plugins

Every rule in the sheet targets one of exactly three things: a shipped token, a
shipped slot, or a `.dsh-quartz-` box the plugin renders itself. That is what
lets it be a theme instead of a pile of patches, and it is enforced rather than
intended:

- **No foreign hooks.** A test scans the emitted stylesheet for the class and
  data-attribute prefixes of the plugins it was developed alongside; the sheet
  contains none of them. A rule keyed to one plugin's class does nothing for the
  other nine and breaks the day that plugin renames it.
- **No layout or positioning of foreign content.** `position`, `overflow`,
  `transform`, `filter`, `contain` and `will-change` are never applied to a slot
  anchor or a shipped class. Each of them can hand a plugin a new containing
  block — an ancestor that gains one silently re-anchors the plugin's own
  `position: fixed` popover, and an ancestor with `overflow: hidden` then clips
  it out of sight. That is not hypothetical: a 20px backdrop-filter on a 30px
  plugin row did exactly this and made a working plugin look dead, which is why
  those rows are painted and never blurred.
- **Text surfaces are dense in both shells and both palettes.** Cards, overlays
  and menus are near-solid whether or not anything is installed beside this
  plugin.
- **The two seats that stack plugin rows over the conversation** get a dense
  local material and a local ground token. Any plugin mounting in `shell.bottom`
  or `conversation.composer.dock` inherits it; the rule never learns which
  plugin it is.

Because of that, the plugin needs nothing else installed to do its job, and a
new plugin never requires an update here.

## Limits

- The plugin paints nothing of its own over the whole window except the finish
  layers, which are `pointer-events: none` and never take a click.
- Pane edges are matched by the shipped class suffix (`centerCol`,
  `rightbarCol`, `bottomRow`). If a future shell renames them, the edge
  disappears and everything else keeps working — no layout depends on it.
- A plugin that repaints a pane background with its own opaque colour will win
  over this tint. That is the correct precedence; Quartz does not override
  component paint.
- The material is the window's. Full-screen, a screenshot of the app, and any
  remote view show the tint without the blur behind it.

## Prior art, and why this is not built on it

There are good Liquid Glass implementations for the web, and all of them solve
a different problem than this plugin:

| Project | What it is |
| --- | --- |
| [dpawlikowski/liquid-glass](https://github.com/dpawlikowski/liquid-glass) | iOS 26-style glass in pure CSS + SVG: real refraction and chromatic aberration, no WebGL, droppable behind any element |
| [rdev/liquid-glass-react](https://github.com/rdev/liquid-glass-react) | the React take on the same idea — SVG displacement, chromatic aberration |
| [ccl125/liquid-glass](https://github.com/ccl125/liquid-glass) | a refraction lens for `backdrop-filter` (SVG displacement map), vanilla core plus a React wrapper, zero dependencies |
| [Sasivisvan/Glass-Morphism](https://github.com/Sasivisvan/Glass-Morphism) | ready-made glass components with specular rims and moving highlights |

They all render their **own** glass element on top of a normal page, and their
signature effect — light bending at the rim — comes from an SVG displacement map
wired into `backdrop-filter: url(#filter)`. Two reasons that is not what this
plugin needs:

1. **The real material is already here.** The desktop window is created with
   macOS vibrancy; the glass exists and the shipped stylesheet is covering it
   with opaque paint. Adding a library's glass would put fake glass over real
   glass, and its blur would replace the window's rather than reveal it.
2. **Chromium does not take an SVG filter in `backdrop-filter`.** The shell is
   Electron, so the refraction rim those projects are built around cannot run
   here at all — an implementation that fell back to `blur()` would keep the
   cost and lose the effect.

What is left is the part Apple actually specifies in words: material hierarchy
by weight, one light source, a lit top edge, no translucent layer stacked on
another, and legibility bought with density rather than colour. That is what
this plugin implements, against the app's own tokens.
