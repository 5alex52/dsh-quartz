/**
 * dsh-quartz — Liquid Glass for the DeepSeek Harness desktop shell.
 *
 * ## Three shells, three answers
 *
 * The plugin is loaded by every DSH web client there is: the Electron window,
 * a browser tab, and the mobile app's WebView (which opens the host's own web
 * version with a one-time token). Only one of those owns a window the OS will
 * frost, so the plugin decides first and then does only what is honest there.
 *
 *   - `native` — the desktop shell on macOS. The window is created with
 *     `vibrancy: "sidebar"`, `visualEffectState: "active"` and
 *     `backgroundColor: "#00000000"`, so the material is already behind the
 *     page. What hides it is paint: the columns fill with opaque tokens. This
 *     mode clears the canvas, re-tints every surface token that carries a
 *     background, and draws the finish.
 *   - `web` — any browser. Browsers have no vibrancy to reveal, so clearing a
 *     background would show the browser's own white, not glass. Everything
 *     except the background still applies: the lit pane edges, the specular
 *     sweep, the menu blur, and the card families of the token layer. Those
 *     cards are a legibility rule rather than a material — a popover in a tab
 *     hangs over the same conversation text — so they are emitted at full
 *     weight while no ground token is touched and no canvas is cleared. The
 *     grain stays behind (invisible on an opaque fill, and a full-viewport
 *     `soft-light` layer is a compositing cost with nothing to show).
 *   - `mobile` — phones and tablets, including the DSH app's WebView. Nothing
 *     is registered at all: not the background, not the finish. A phone has no
 *     material under it either, and full-screen grain costs battery for a
 *     texture nobody can resolve.
 *
 * The `native` test needs two independent facts, and the background is only
 * ever touched when both hold: `data-platform === 'darwin'` (set by the
 * desktop preload and by nothing else) *and* an Electron user agent. A plugin
 * that trusted the OS alone would clear the canvas of a phone that happens to
 * report `darwin`, and show white where a fill used to be.
 *
 * ## Where the paint actually comes from
 *
 * The theme service projects every token as an inline custom property on
 * `document.body` (`ThemeProjector.apply`: `body.style.setProperty(name,
 * value)`), so a token override reaches every surface through inheritance and
 * nothing in the cascade can shadow it. Four families matter, and an earlier
 * version of this plugin missed two of them:
 *
 *   1. the ground — `--dsw-alias-bg-base`, painted by the layout's column and
 *      again by the conversation root inside it. This one really is glass.
 *   2. the sidebar — painted from `--dsw-specific-sidebar-tint` under a
 *      four-stop gradient of `--dsw-specific-sidebar-wash-*` on macOS. The
 *      gradient is retired here: a light layer over a light layer is exactly
 *      what collapses legibility.
 *   3. the raised surfaces — `--dsw-alias-bg-layer-1` / `-2`. These are *not*
 *      glass. They are the app's opaque cards: plugin strips, list rows,
 *      previews, and every popover a plugin builds on a layer token. Thinning
 *      them made each of those a veil over whatever it floated above, which
 *      reads as "every popup is a smudge". They stay near-opaque, and a step
 *      of translucency is all they get.
 *   4. the menus — `--dsw-specific-menu` (and `--dsw-menu-surface-fill`, the
 *      token it aliases) under `--dsw-menu-backdrop-filter`. The shell paints
 *      its own popovers from these, and it never used the layer tokens, so
 *      leaving them alone meant the plugin's own popovers were the only ones
 *      that stayed stock. They are densest of all: text floats on them.
 *
 * ## The contract with other plugins
 *
 * This half is a theme for a page it does not own, so it only ever touches
 * three kinds of thing: a shipped token, a shipped slot, or a `.dsh-quartz-`
 * box it renders itself. No rule names another plugin, and no rule applies
 * `position`, `overflow`, `transform`, `filter`, `contain` or `will-change` to
 * a slot anchor or a shipped class: each of those can hand a plugin a new
 * containing block, which silently re-anchors its own `position: fixed`
 * popover and then clips it out of sight. Tests enforce all of it, so the
 * plugin keeps working with nothing else installed and needs no update when
 * another plugin appears.
 *
 * ## Apple's material rules, as applied
 *
 * Materials encode hierarchy, and a bigger surface must read as thicker:
 *
 *   - the sidebar is the heaviest structural chrome, always behind content;
 *   - the reading columns sit just under it;
 *   - raised cards and nested cards stay near-opaque, because they carry text
 *     and whatever is behind them is not theirs to show;
 *   - popovers and menus stay densest: a menu is a place to read, not a window.
 *
 * A light translucent surface is never stacked on another light one. Text stays
 * on the shipped label tokens — over a changing backdrop legibility comes from
 * the material being thick enough, not from recolouring type. Where two seats
 * (`shell.bottom`, the composer dock) put arbitrary plugin rows directly over
 * the conversation, they get a dense local material rather than the ground's
 * translucency, because that is the only way their text can be read.
 *
 * Tuning lives in Settings → Glass: a density slider, a grain slider and a
 * finish switch. All three are live, and none of them re-registers anything.
 */
window.__ModuleLoader__.load({
  id: 'dsh-quartz',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const SOURCE = 'dsh-quartz'
    const SETTINGS_KEY = `${SOURCE}.settings`

    /* ------------------------------------------------------------------ *
     * Which shell is this?                                                 *
     * ------------------------------------------------------------------ */

    /**
     * Classify the client before touching anything.
     *
     * Order matters: a phone is a phone even if its WebView were told to
     * impersonate a desktop browser, because the desktop marker is checked
     * last and the WebView never has it.
     *
     * @param {{ userAgent?: string, maxTouchPoints?: number, platform?: string }} env
     * @returns {'native' | 'web' | 'mobile'}
     */
    function classify(env) {
      const agent = env.userAgent ?? ''
      const touch = env.maxTouchPoints ?? 0

      if (/Android|iPhone|iPod|iPad|Windows Phone|Mobi/i.test(agent)) return 'mobile'
      // iPadOS sends a Macintosh agent but always reports a touch screen.
      if (/Macintosh/.test(agent) && touch > 1) return 'mobile'

      // `data-platform` is written by the desktop preload from `process.platform`
      // and by nothing else; an Electron agent says the page runs in a shell
      // rather than a browser. Both, or this window is not ours.
      const electron = /\bElectron\/\d/.test(agent)
      if (env.platform === 'darwin' && electron) return 'native'

      return 'web'
    }

    /* ------------------------------------------------------------------ *
     * Settings                                                             *
     * ------------------------------------------------------------------ */

    /**
     * The three values that change what the material looks like.
     *
     * `opacity` is the whole weight axis: it is the density of the reading
     * ground and the sidebar, and every translucent surface is derived from
     * it. `grain` and `finish` are the finish. There is deliberately no blur
     * knob: the window's vibrancy already blurs, and a second radius on top of
     * it could only smear what the density did not already hide.
     */
    const DEFAULTS = Object.freeze({
      opacity: 0.88,
      grain: 0.018,
      finish: true,
    })

    const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

    /** A knob's position on its own track, as a CSS percentage. */
    const fill = (value, min, max) =>
      `${Math.round(((clamp(value, min, max) - min) / (max - min)) * 1000) / 10}%`

    /** Coerce anything (a hand-edited file, an old version) into a valid set. */
    function normalize(raw) {
      const source = raw !== null && typeof raw === 'object' ? raw : {}
      const number = (value, fallback, min, max) =>
        typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback

      return {
        opacity: number(source.opacity, DEFAULTS.opacity, 0.55, 0.99),
        grain: number(source.grain, DEFAULTS.grain, 0, 0.06),
        finish: typeof source.finish === 'boolean' ? source.finish : DEFAULTS.finish,
      }
    }

    function readSettings(storage) {
      try {
        const text = storage?.getItem(SETTINGS_KEY)
        return normalize(text === null || text === undefined ? null : JSON.parse(text))
      } catch {
        // A corrupt or unreadable store must never stop the material.
        return normalize(null)
      }
    }

    /** The single source of truth for the settings page and the token layer. */
    function createStore(initial) {
      let state = { ...initial }
      const listeners = new Set()

      const emit = () => {
        for (const listener of listeners) listener()
      }

      return {
        get: () => state,
        set(patch) {
          state = { ...state, ...patch }
          emit()
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
      }
    }

    /* ------------------------------------------------------------------ *
     * Material                                                             *
     * ------------------------------------------------------------------ */

    /**
     * The shipped fills these materials tint. Kept as hex so the plugin never
     * introduces a colour that is not already in the palette; `menu` is the
     * macOS menu tone the shell itself uses.
     */
    const FILL = {
      light: { base: '#f9fafb', layer1: '#ffffff', layer2: '#ffffff', overlay: '#ffffff', menu: '#f8f9fa' },
      dark: { base: '#151517', layer1: '#232324', layer2: '#2c2c2e', overlay: '#1e1e20', menu: '#303136' },
    }

    /**
     * One number, then an alpha per surface.
     *
     * `opacity` is the density the user sees in the reading area, and the
     * reading area is painted twice: the layout's column fills with
     * `--dsw-alias-bg-base` and the conversation root inside it fills with the
     * same token. Two translucent layers of `a` composite to `1-(1-a)^2`, so a
     * token of 0.6 renders as 0.84 — which is why a "60% glass" looked like it
     * never changed. The token alpha is therefore solved backwards from the
     * wanted result (`a = 1-sqrt(1-opacity)`), and surfaces painted once — the
     * sidebar — take the number as it is.
     *
     * Everything above the ground is a different kind of thing. A raised card
     * is not a smaller window into the wallpaper; it is a sheet of material
     * that carries text, and thinning it turns it into a veil. `layer1` and
     * `layer2` therefore stay near-opaque, and the menus — where text is the
     * only content — are densest of all. `dock` is the local material the two
     * plugin seats under the conversation draw their rows on.
     */
    const stacked = (target) => 1 - Math.sqrt(1 - clamp(target, 0, 0.999))

    function alphas(opacity) {
      return {
        base: stacked(opacity),
        sidebar: clamp(opacity, 0, 0.999),
        layer1: 0.97,
        layer2: 0.95,
        overlay: 0.99,
        menu: 0.97,
        dock: 0.94,
      }
    }

    /** Reduce Transparency / Increase Contrast: solid enough to stand alone. */
    const SOLID = { base: 0.97, sidebar: 0.98, layer1: 0.99, layer2: 0.98, overlay: 1, menu: 1, dock: 0.99 }

    /**
     * Token → the material it names. `menu` covers the fill, the alias the
     * fill is defined from, and the sticky group header inside a menu, so a
     * menu never has one opaque bar over a translucent sheet.
     */
    const TOKENS = [
      ['--dsw-alias-bg-base', 'base'],
      ['--dsw-alias-bg-layer-1', 'layer1'],
      ['--dsw-alias-bg-layer-2', 'layer2'],
      ['--dsw-alias-bg-overlay', 'overlay'],
      ['--dsw-specific-menu', 'menu'],
      ['--dsw-menu-surface-fill', 'menu'],
      ['--dsw-alias-menu-group-header-fill', 'menu'],
      ['--dsw-specific-sidebar-fill', 'sidebar'],
      // What macOS actually paints the sidebar with, under its wash gradient.
      ['--dsw-specific-sidebar-tint', 'sidebar'],
    ]

    /**
     * The sidebar's wash gradient, retired. It is a second translucent layer
     * over the tint, and a light material stacked on a light one is exactly
     * what collapses legibility. Transparency here, so the gradient stops
     * contribute nothing and one material remains.
     */
    const WASH = [
      '--dsw-specific-sidebar-wash-top',
      '--dsw-specific-sidebar-wash-top-clear',
      '--dsw-specific-sidebar-wash-bottom-clear',
      '--dsw-specific-sidebar-wash-bottom',
    ]

    /** @returns {[number, number, number]} */
    function rgb(hex) {
      const value = Number.parseInt(hex.slice(1), 16)
      return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]
    }

    function rgba(hex, alpha) {
      const [r, g, b] = rgb(hex)
      return `rgba(${r}, ${g}, ${b}, ${Math.round(alpha * 1000) / 1000})`
    }

    /**
     * The complete token layer for one material state; both palettes are
     * mandatory by contract, so a scheme switch can never land on a value we
     * did not choose.
     * @param {number} opacity
     * @param {boolean} solid - near-opaque variant for accessibility switches.
     */
    function tokenLayer(opacity, solid) {
      const weight = alphas(opacity)
      /** @type {Record<string, { light: string, dark: string }>} */
      const layer = {}

      for (const [token, surface] of TOKENS) {
        const tone = surface === 'sidebar' ? 'base' : surface
        layer[token] = {
          light: rgba(FILL.light[tone], solid ? SOLID[surface] : weight[surface]),
          dark: rgba(FILL.dark[tone], solid ? SOLID[surface] : weight[surface]),
        }
      }

      for (const token of WASH) layer[token] = { light: 'transparent', dark: 'transparent' }

      return layer
    }

    /**
     * The half of the token layer that is a legibility rule rather than a
     * material: cards, floating overlays and menus carry text, and text on a
     * see-through sheet cannot be read wherever that sheet sits — over the
     * window's wallpaper in the desktop shell, over the page in a browser tab.
     *
     * A browser has no OS material behind it, so thinning its ground would
     * reveal nothing and the density knob would be a switch that changes
     * nothing: it keeps its ground. It gets these at full weight, because every
     * plugin in a tab reads the same shipped tokens, and this is what keeps
     * their popovers readable there too.
     * @returns {Record<string, { light: string, dark: string }>}
     */
    function cardLayer() {
      /** @type {Record<string, { light: string, dark: string }>} */
      const layer = {}
      for (const [token, surface] of TOKENS) {
        if (surface === 'base' || surface === 'sidebar') continue
        layer[token] = {
          light: rgba(FILL.light[surface], SOLID[surface]),
          dark: rgba(FILL.dark[surface], SOLID[surface]),
        }
      }
      return layer
    }

    /* ------------------------------------------------------------------ *
     * Finish                                                               *
     * ------------------------------------------------------------------ */

    /** Frozen grain: a small tile of desaturated fractal noise, repeated. */
    const GRAIN =
      "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'>" +
      "<filter id='q'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/>" +
      "<feColorMatrix type='saturate' values='0'/></filter>" +
      "<rect width='180' height='180' filter='url(%23q)'/></svg>\")"

    const LAYER = {
      position: 'fixed',
      inset: 0,
      pointerEvents: 'none',
      // Above the panes, below anything portalled for a dialog or menu.
      zIndex: 1,
    }

    const GRAIN_STYLE = {
      ...LAYER,
      backgroundImage: GRAIN,
      backgroundRepeat: 'repeat',
      mixBlendMode: 'soft-light',
      opacity: 'var(--dsh-quartz-grain)',
    }

    /** One light source, high and left: the sweep is the pane catching it. */
    const SHEEN_STYLE = {
      ...LAYER,
      backgroundImage:
        'linear-gradient(118deg, rgba(255, 255, 255, 0.55) 0%, rgba(255, 255, 255, 0) 24%, ' +
        'rgba(255, 255, 255, 0) 76%, rgba(255, 255, 255, 0.30) 100%)',
      opacity: 'var(--dsh-quartz-sheen)',
    }

    /** The lit edge of the window itself, then of each pane (deep rules below). */
    const EDGE_STYLE = {
      ...LAYER,
      boxShadow: 'inset 0 1px 0 var(--dsh-quartz-rim)',
    }

    function GlassFinish() {
      return h(
        React.Fragment,
        null,
        h('div', { 'aria-hidden': true, key: 'grain', style: GRAIN_STYLE }),
        h('div', { 'aria-hidden': true, key: 'sheen', style: SHEEN_STYLE }),
        h('div', { 'aria-hidden': true, key: 'edge', style: EDGE_STYLE }),
      )
    }

    /**
     * The finish for a shell that has no material under the page: the light,
     * not the texture. Grain at this weight is invisible on an opaque fill, and
     * a full-viewport `soft-light` layer makes the browser composite the whole
     * app for a texture nobody can see, so the browser goes without it.
     */
    function GlassFinishLit() {
      return h(
        React.Fragment,
        null,
        h('div', { 'aria-hidden': true, key: 'sheen', style: SHEEN_STYLE }),
        h('div', { 'aria-hidden': true, key: 'edge', style: EDGE_STYLE }),
      )
    }

    /* ------------------------------------------------------------------ *
     * Stylesheet                                                           *
     * ------------------------------------------------------------------ */

    const CSS = `
/* The material lives behind the page, and only the desktop shell puts one
   there. Every background rule in this sheet is gated on the class the shell
   mode adds, so a browser or a phone can never match one and can never be left
   showing white where a fill used to be. */
html.dsh-quartz-native,
html.dsh-quartz-native body {
  background: transparent;
}

/* The reading columns are left to the token layer on purpose: the shell paints
   the column AND the conversation root inside it with the same token, and a
   rule here would make that a third layer. The compensation in alphas is
   what makes the result match the knob. */

/* The sidebar is one material. macOS paints it from the tint under a wash
   gradient; leaving that gradient in place stacks a second translucent layer
   over the first, which is exactly the "too transparent" the token layer
   alone could not fix. */
html.dsh-quartz-native [class*='sidebarCol'] {
  background-image: none !important;
  background-color: var(--dsh-quartz-sidebar) !important;
}

/* Menus get their density from the token layer. Only the radius of the blur is
   ours: the shell ships 40px, which is a composite of the page into a haze.
   A shorter blur on a near-opaque sheet turns what little remains into a tint
   instead of a smear. This is the one material rule a browser tab gets too:
   the haze is painted from the page itself, so it is exactly as unreadable
   there, while the ground stays whatever the page already chose. */
html.dsh-quartz-native,
html.dsh-quartz-web {
  --dsw-menu-backdrop-filter: blur(28px) saturate(180%);
}

/* Two seats put arbitrary plugin rows directly over the conversation: the
   bottom strip below all three columns, and the ambient dock under the
   composer. Their slot anchor is \`display: contents\`, so each entry's root is
   a direct child and they can share one material. Dense on purpose — a veil
   there is not glass, it is a smudge over text. The local token override is
   what reaches the rows that paint themselves with \`--dsw-alias-bg-base\`.

   These two rules paint a material; they deliberately do not blur it. A
   backdrop-filter is not a cosmetic property here: it makes the element a
   containing block for every descendant, so anything that positions itself
   \`fixed\` stops resolving against the viewport and starts resolving
   against the row — and a row with \`overflow: hidden\` then clips it away. A plugin
   row is the likeliest content to carry such a popover, so this blur is not
   ours to take. Both rows are dense enough that it bought nothing anyway. */
html.dsh-quartz-native [data-slot='shell.bottom'],
html.dsh-quartz-native [data-slot='conversation.composer.dock'] {
  --dsw-alias-bg-base: var(--dsh-quartz-dock);
}

html.dsh-quartz-native [data-slot='shell.bottom'] > *,
html.dsh-quartz-native [data-slot='conversation.composer.dock'] > * {
  box-sizing: border-box;
  background-color: var(--dsh-quartz-dock);
}

html.dsh-quartz-native [data-slot='conversation.composer.dock'] > * {
  border-radius: var(--dsw-radius-md, 12px);
  box-shadow: inset 0 1px 0 var(--dsh-quartz-rim);
}

/* Material variables, per palette. Values only; the layers read them. */
html {
  --dsh-quartz-rim: rgba(255, 255, 255, 0.5);
  --dsh-quartz-grain: 0.018;
  --dsh-quartz-sheen: 0.05;
  --dsh-quartz-sidebar: transparent;
  --dsh-quartz-dock: transparent;
  --dsh-quartz-track: rgba(38, 49, 72, 0.14);
  --dsh-quartz-track-edge: rgba(0, 0, 0, 0.08);
  --dsh-quartz-knob: #ffffff;
  --dsh-quartz-knob-edge: rgba(0, 0, 0, 0.16);
  --dsh-quartz-control: rgba(255, 255, 255, 0.66);
  --dsh-quartz-control-edge: rgba(0, 0, 0, 0.10);
  --dsh-quartz-control-hover: rgba(38, 49, 72, 0.10);
}

/* Only the rim and the control wells have a palette-specific default: grain
   and sheen are written on the root from the settings, so a value here would
   be dead. */
body[data-ds-dark-theme] {
  --dsh-quartz-rim: rgba(255, 255, 255, 0.13);
  --dsh-quartz-track: rgba(255, 255, 255, 0.18);
  --dsh-quartz-track-edge: rgba(255, 255, 255, 0.10);
  --dsh-quartz-knob: #f4f5f7;
  --dsh-quartz-knob-edge: rgba(0, 0, 0, 0.5);
  --dsh-quartz-control: rgba(255, 255, 255, 0.09);
  --dsh-quartz-control-edge: rgba(255, 255, 255, 0.12);
  --dsh-quartz-control-hover: rgba(255, 255, 255, 0.16);
}

/* A lit top edge on each pane, the way glass catches light along its rim.
   Matched by the shipped class suffix: if a future shell renames a pane, the
   rule simply stops matching instead of misplacing anything. */
html.dsh-quartz-deep [class*='centerCol'],
html.dsh-quartz-deep [class*='rightbarCol'],
html.dsh-quartz-deep [class*='sidebarCol'],
html.dsh-quartz-deep [class*='bottomRow'] {
  box-shadow: inset 0 1px 0 var(--dsh-quartz-rim);
}

/* Reduce Transparency flattens the OS material to a solid grey, so the finish
   would be frosting over nothing: drop it and let the tokens go solid. */
@media (prefers-reduced-transparency: reduce) {
  html {
    --dsh-quartz-rim: transparent;
    --dsh-quartz-grain: 0;
    --dsh-quartz-sheen: 0;
  }
}

/* ── Settings → Glass ────────────────────────────────────────────────────
   Rows follow the settings panel's own grammar — 14/22 title, 12/18
   description, a 0.5px hairline, 16px of air — so the page belongs where it
   is. The controls are the part that is ours: a lit, translucent well, a
   white knob with a real shadow, and feedback by light rather than by
   colour. */
.dsh-quartz-page {
  display: flex;
  flex-direction: column;
}

.dsh-quartz-lead {
  padding: 4px 0 8px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
}

.dsh-quartz-lead-title {
  margin: 0;
  font-size: 14px;
  font-weight: 400;
  line-height: 22px;
  color: var(--dsw-alias-label-primary);
}

.dsh-quartz-lead-desc {
  margin: 4px 0 0;
  font-size: 12px;
  font-weight: 400;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
}

.dsh-quartz-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
}

.dsh-quartz-field[data-last] {
  border-bottom: none;
}

.dsh-quartz-field-head {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.dsh-quartz-field-title {
  flex: 1;
  min-width: 0;
  font-size: 14px;
  font-weight: 400;
  line-height: 22px;
  color: var(--dsw-alias-label-primary);
}

.dsh-quartz-field-value {
  flex: none;
  font-size: 14px;
  line-height: 22px;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-secondary);
}

.dsh-quartz-field-desc {
  font-size: 12px;
  font-weight: 400;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
}

/* The slider is the shell's own range element, re-cut: a translucent well with
   a lit top edge, the filled part in the brand colour, and a white knob with a
   real drop shadow so it reads as sitting on the material rather than in it.
   \`--dsh-quartz-fill\` is written per value by the component. */
.dsh-quartz-range {
  -webkit-appearance: none;
  appearance: none;
  display: block;
  width: 100%;
  height: 22px;
  margin: 0;
  background: transparent;
  cursor: pointer;
}

.dsh-quartz-range:focus-visible {
  outline: none;
}

.dsh-quartz-range::-webkit-slider-runnable-track {
  height: 6px;
  border-radius: 999px;
  background:
    linear-gradient(
      to right,
      var(--dsw-alias-brand-primary) 0 var(--dsh-quartz-fill, 0%),
      var(--dsh-quartz-track) var(--dsh-quartz-fill, 0%) 100%
    );
  box-shadow:
    inset 0 1px 0 rgba(0, 0, 0, 0.08),
    0 0 0 0.5px var(--dsh-quartz-track-edge);
}

.dsh-quartz-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  box-sizing: border-box;
  width: 18px;
  height: 18px;
  margin-top: -6px;
  border: 0.5px solid var(--dsh-quartz-knob-edge);
  border-radius: 50%;
  background: var(--dsh-quartz-knob);
  box-shadow:
    0 1px 2px rgba(0, 0, 0, 0.28),
    0 0.5px 0 rgba(255, 255, 255, 0.6) inset;
  transition: transform 140ms cubic-bezier(0.23, 1, 0.32, 1);
}

.dsh-quartz-range:active::-webkit-slider-thumb {
  transform: scale(1.08);
}

.dsh-quartz-range:focus-visible::-webkit-slider-thumb {
  box-shadow:
    0 1px 2px rgba(0, 0, 0, 0.28),
    0 0 0 3px var(--dsw-alias-brand-primary);
}

/* The switch is a well and a knob: off is the translucent track, on is the
   brand fill, and the knob keeps the same white material as the slider. */
.dsh-quartz-switch {
  position: relative;
  flex: none;
  width: 38px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: var(--dsh-quartz-track);
  box-shadow:
    inset 0 0 0 0.5px var(--dsh-quartz-track-edge),
    inset 0 1px 0 rgba(0, 0, 0, 0.08);
  cursor: pointer;
  transition: background-color 180ms cubic-bezier(0.23, 1, 0.32, 1);
}

.dsh-quartz-switch[aria-checked='true'] {
  background: var(--dsw-alias-brand-primary);
  box-shadow: inset 0 0 0 0.5px rgba(0, 0, 0, 0.12);
}

.dsh-quartz-switch:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, currentColor);
  outline-offset: 2px;
}

.dsh-quartz-switch-knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--dsh-quartz-knob);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
  transition: transform 180ms cubic-bezier(0.23, 1, 0.32, 1);
}

.dsh-quartz-switch[aria-checked='true'] .dsh-quartz-switch-knob {
  transform: translateX(16px);
}

/* A ghost button with real material: a half-pixel edge, a lit top, and a hover
   that brightens the sheet instead of painting a grey rectangle on it. */
.dsh-quartz-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 28px;
  padding: 0 12px;
  border: 0.5px solid var(--dsh-quartz-control-edge);
  border-radius: var(--dsw-radius-md, 12px);
  background: var(--dsh-quartz-control);
  -webkit-backdrop-filter: blur(12px) saturate(180%);
  backdrop-filter: blur(12px) saturate(180%);
  box-shadow: inset 0 1px 0 var(--dsh-quartz-rim);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  transition:
    background-color 120ms ease-out,
    transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
}

@media (hover: hover) {
  .dsh-quartz-button:hover {
    background-color: var(--dsh-quartz-control-hover);
  }
}

.dsh-quartz-button:active {
  transform: scale(0.97);
}

.dsh-quartz-button:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, currentColor);
  outline-offset: 2px;
}

.dsh-quartz-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 0 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
}

@media (prefers-reduced-motion: reduce) {
  .dsh-quartz-range::-webkit-slider-thumb,
  .dsh-quartz-switch,
  .dsh-quartz-switch-knob,
  .dsh-quartz-button {
    transition: none;
  }

  .dsh-quartz-button:active {
    transform: none;
  }
}

@media (prefers-reduced-transparency: reduce) {
  .dsh-quartz-button {
    background: var(--dsw-alias-bg-module-platform);
  }
}
`

    /* ------------------------------------------------------------------ *
     * Copy                                                                 *
     * ------------------------------------------------------------------ */

    /** Dictionary namespace owned by this plugin. */
    const NS = SOURCE

    /**
     * Quartz's Settings copy, keyed by locale. It is registered with the
     * Client locale service, so the page follows the app's active language
     * (and falls back to English) instead of guessing from the browser's
     * language.
     */
    const TEXT = {
      en: {
        nav: 'Glass',
        title: 'Quartz glass',
        lead: 'The glass under this window, and its finish.',
        density: 'Density',
        densityDesc: 'How thick the reading area and the sidebar are. The thicker, the less of the wallpaper shows.',
        grain: 'Grain',
        grainDesc: 'A fine texture on the material. Invisible over an opaque fill.',
        finish: 'Sheen & edges',
        finishDesc: 'A specular sweep across the window and a lit top edge on each pane.',
        reset: 'Reset',
        hint: 'Live — no reload',
      },
      ru: {
        nav: 'Стекло',
        title: 'Стекло Quartz',
        lead: 'Материал этого окна и его отделка.',
        density: 'Плотность',
        densityDesc: 'Насколько плотные область чтения и сайдбар. Чем плотнее, тем меньше видно фон.',
        grain: 'Зерно',
        grainDesc: 'Тонкая текстура материала. На непрозрачном фоне не видна.',
        finish: 'Глянец и кромки',
        finishDesc: 'Блик по окну и подсвеченная верхняя кромка каждой панели.',
        reset: 'Сбросить',
        hint: 'Живо, без перезагрузки',
      },
    }

    /* ------------------------------------------------------------------ *
     * Plugin                                                               *
     * ------------------------------------------------------------------ */

    return {
      inject: ['theme', 'slots', 'locale'],
      apply(ctx) {
        // Register the dictionaries as an owned effect and translate through
        // the locale service: a locale switch rerenders the settings page and
        // rereads the navigation label without a reload.
        const locale = ctx.locale ?? (typeof ctx.get === 'function' ? ctx.get('locale') : undefined)
        if (typeof locale?.register === 'function') {
          ctx.effect(() => locale.register(NS, TEXT), 'quartz: locale')
        }
        const translate =
          typeof locale?.bind === 'function'
            ? locale.bind(NS)
            : (key) => {
                let active = ''
                try {
                  active = locale?.getLocale?.()?.active ?? ''
                } catch {
                  active = ''
                }
                const dict = String(active).toLowerCase().startsWith('ru') ? TEXT.ru : TEXT.en
                return dict[key] ?? TEXT.en[key]
              }

        const root = document.documentElement
        const agent = typeof navigator === 'object' ? navigator.userAgent : ''
        const storage = (() => {
          try {
            return typeof localStorage === 'object' ? localStorage : undefined
          } catch {
            return undefined
          }
        })()

        const store = createStore(readSettings(storage))

        const readMode = () =>
          classify({
            userAgent: agent,
            maxTouchPoints: typeof navigator === 'object' ? navigator.maxTouchPoints : 0,
            platform: root.dataset.platform,
          })

        // The desktop preload writes `data-platform` itself on DOMContentLoaded
        // (`markDocumentPlatform` defers to that event, because the document
        // root does not exist when a preload runs). A client plugin, however,
        // can mount while the document is still parsing. Waiting one event is
        // cheaper than guessing: a browser never needs the wait, and a shell
        // that already fired the event mounts straight away.
        if (/\bElectron\/\d/.test(agent) && document.readyState === 'loading') {
          let cancelled = false
          ctx.effect(
            () => () => {
              cancelled = true
            },
            'quartz: boot guard',
          )
          window.addEventListener(
            'DOMContentLoaded',
            () => {
              if (!cancelled) mount(readMode())
            },
            { once: true },
          )
          return
        }

        mount(readMode())

        /** Register everything this shell should get, and nothing it should not. */
        function mount(mode) {
          // Recorded on the root so anyone — including a phone with no console —
          // can read what the plugin decided: native, web or mobile.
          root.dataset.dshQuartz = mode

          // A phone gets nothing: no markers, no stylesheet, no tokens, no
          // finish. Registering nothing is the only way to be sure its
          // background stays the one the app chose for it.
          if (mode === 'mobile') return

          const native = mode === 'native'

          // 1. The mark that scopes every rule and tells the two shells apart.
          ctx.effect(() => {
            const mark = `dsh-quartz-${mode}`
            root.classList.add(mark)
            return () => {
              root.classList.remove(mark)
              delete root.dataset.dshQuartz
            }
          }, 'quartz: shell mode')

          // 2. Finish + lit edges.
          ctx.effect(() => {
            const style = document.createElement('style')
            style.id = `${SOURCE}-style`
            style.textContent = CSS
            document.head.append(style)
            return () => style.remove()
          }, 'quartz: stylesheet')

          // 3. The material: token layer (native only) and the variables the
          //    finish reads. Recomposed on every settings change, so the page
          //    is live.
          ctx.effect(() => {
            const switches = [
              window.matchMedia('(prefers-reduced-transparency: reduce)'),
              window.matchMedia('(prefers-contrast: more)'),
            ]

            let release = null
            let signature = ''

            const paint = () => {
              const settings = store.get()
              const weight = alphas(settings.opacity)
              const dark = document.body?.hasAttribute?.('data-ds-dark-theme') === true
              const palette = dark ? FILL.dark : FILL.light

              root.style.setProperty('--dsh-quartz-sidebar', rgba(palette.base, weight.sidebar))
              root.style.setProperty('--dsh-quartz-dock', rgba(palette.base, weight.dock))
              root.style.setProperty('--dsh-quartz-grain', String(settings.grain))
              root.style.setProperty('--dsh-quartz-sheen', settings.finish ? '0.05' : '0')
              root.style.setProperty('--dsh-quartz-rim', settings.finish ? '' : 'transparent')

              // A tab gets the card families and nothing else: they are a
              // legibility rule, so a plugin's popover reads there as it does
              // in the shell, while the ground stays the one the page chose.
              if (!native) {
                if (signature === 'web') return
                signature = 'web'
                release?.()
                release = ctx.theme.overrideTokens(SOURCE, cardLayer())
                return
              }
              // The token layer only needs a rebuild when its own inputs moved;
              // everything else is a CSS variable the browser applies itself.
              const solid = switches.some((query) => query.matches)
              const next = `${settings.opacity}:${solid}`
              if (next === signature) return
              signature = next
              release?.()
              release = ctx.theme.overrideTokens(SOURCE, tokenLayer(settings.opacity, solid))
            }

            paint()

            const off = store.subscribe(paint)
            const onScheme = () => paint()
            for (const query of switches) query.addEventListener('change', onScheme)
            // The palette attribute lives on body and flips with the theme.
            const schemeObserver = new MutationObserver(() => paint())
            if (document.body) {
              schemeObserver.observe(document.body, {
                attributes: true,
                attributeFilter: ['data-ds-dark-theme'],
              })
            }

            return () => {
              off()
              for (const query of switches) query.removeEventListener('change', onScheme)
              schemeObserver.disconnect()
              release?.()
            }
          }, 'quartz: material')

          // 4. Pane edges, once the shell has painted its frame.
          ctx.effect(() => {
            /** @type {MutationObserver | undefined} */
            let observer
            const mark = () => {
              if (document.querySelector('[class*="centerCol"]') === null) return false
              root.classList.add('dsh-quartz-deep')
              return true
            }
            if (!mark()) {
              observer = new MutationObserver(() => {
                if (mark()) observer?.disconnect()
              })
              observer.observe(document.body, { childList: true, subtree: true })
            }
            return () => {
              observer?.disconnect()
              root.classList.remove('dsh-quartz-deep')
            }
          }, 'quartz: pane edges')

          // 5. The finish layers ride the frame overlay above every column.
          ctx.slots.inject('shell.overlay', () =>
            ctx.slots.register(
              { name: 'shell.overlay', id: `${SOURCE}-finish`, order: 10 },
              native ? GlassFinish : GlassFinishLit,
            ),
          )

          // 6. Settings. Only the desktop shell has a material to tune, so a
          //    browser gets no section: every control there would be a switch
          //    that changes nothing. The page itself lives in the Settings
          //    dialog, where a preference belongs, rather than in a floating
          //    panel over the app.
          if (!native) return

          ctx.slots.inject('settings.section', () =>
            ctx.slots.register(
              { name: 'settings.section', id: SOURCE, order: 25, label: () => translate('nav'), locale: NS },
              QuartzSection,
            ),
          )

          ctx.slots.inject('settings.section.icon', () =>
            ctx.slots.register({ name: 'settings.section.icon', id: SOURCE, order: 25 }, QuartzIcon),
          )

          /* ── Components ──────────────────────────────────────────────── */

          /** The nav glyph: a cut gem, drawn in the current label colour. */
          function QuartzIcon(props) {
            const size = typeof props?.size === 'number' ? props.size : 16
            return h(
              'svg',
              { width: size, height: size, viewBox: '0 0 16 16', 'aria-hidden': true },
              h('path', {
                d: 'M8 1.4 13.2 6.6 8 11.8 2.8 6.6Z',
                fill: 'none',
                stroke: 'currentColor',
                strokeWidth: 1.2,
                strokeLinejoin: 'round',
              }),
            )
          }

          function QuartzSection(props) {
            // The slot renderer hands out the framework `t` seat declared by
            // `locale: NS` (and refreshes it on a language switch); the bound
            // translate function keeps direct renders and tests working.
            const t = typeof props?.t === 'function' ? props.t : translate
            const [, setTick] = React.useState(0)
            React.useEffect(() => store.subscribe(() => setTick((tick) => tick + 1)), [])
            const settings = store.get()

            const update = (patch) => {
              store.set(patch)
              try {
                storage?.setItem(SETTINGS_KEY, JSON.stringify(normalize({ ...settings, ...patch })))
              } catch {
                // A store that refuses writes still gets a live preview.
              }
            }

            const percent = Math.round(settings.opacity * 100)
            const grain = (settings.grain * 100).toFixed(1)

            /** One title/description header, shared by every row. */
            const head = (title, description, trailing) =>
              h(
                React.Fragment,
                null,
                h(
                  'div',
                  { className: 'dsh-quartz-field-head' },
                  h('span', { className: 'dsh-quartz-field-title' }, title),
                  trailing ?? null,
                ),
                h('div', { className: 'dsh-quartz-field-desc' }, description),
              )

            return h(
              'div',
              { className: 'dsh-quartz-page' },
              h(
                'div',
                { className: 'dsh-quartz-lead' },
                h('h3', { className: 'dsh-quartz-lead-title' }, t('title')),
                h('p', { className: 'dsh-quartz-lead-desc' }, t('lead')),
              ),

              h(
                'div',
                { className: 'dsh-quartz-field' },
                head(
                  t('density'),
                  t('densityDesc'),
                  h('span', { className: 'dsh-quartz-field-value' }, `${percent}%`),
                ),
                h('input', {
                  className: 'dsh-quartz-range',
                  type: 'range',
                  min: 0.55,
                  max: 0.99,
                  step: 0.01,
                  value: settings.opacity,
                  style: { '--dsh-quartz-fill': fill(settings.opacity, 0.55, 0.99) },
                  'aria-label': t('density'),
                  onChange: (event) => update({ opacity: Number(event.target.value) }),
                }),
              ),

              h(
                'div',
                { className: 'dsh-quartz-field' },
                head(
                  t('grain'),
                  t('grainDesc'),
                  h('span', { className: 'dsh-quartz-field-value' }, `${grain}%`),
                ),
                h('input', {
                  className: 'dsh-quartz-range',
                  type: 'range',
                  min: 0,
                  max: 0.06,
                  step: 0.002,
                  value: settings.grain,
                  style: { '--dsh-quartz-fill': fill(settings.grain, 0, 0.06) },
                  'aria-label': t('grain'),
                  onChange: (event) => update({ grain: Number(event.target.value) }),
                }),
              ),

              h(
                'div',
                { className: 'dsh-quartz-field', 'data-last': '' },
                head(
                  t('finish'),
                  t('finishDesc'),
                  h(
                    'button',
                    {
                      type: 'button',
                      role: 'switch',
                      className: 'dsh-quartz-switch',
                      'aria-checked': settings.finish,
                      'aria-label': t('finish'),
                      onClick: () => update({ finish: !settings.finish }),
                    },
                    h('span', { className: 'dsh-quartz-switch-knob' }),
                  ),
                ),
              ),

              h(
                'div',
                { className: 'dsh-quartz-foot' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-quartz-button',
                    onClick: () => update({ ...DEFAULTS }),
                  },
                  t('reset'),
                ),
                h('span', null, t('hint')),
              ),
            )
          }
        }
      },
    }
  },
})
