/**
 * Logic tests for the browser half. There is no browser in this environment,
 * so these load client.js in a VM with a stubbed module loader, document,
 * navigator, theme service and slot service, then assert the contract the
 * plugin relies on: which shell it recognises, what it changes there, and —
 * the part that matters most — which backgrounds it never touches.
 *
 * The Electron and WebView user agents below are copied from real ones:
 * Electron appends `Electron/<version>` to a Chromium agent, while the macOS
 * browser agent carries no such token, and the iOS/Android ones say so.
 */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')

/** Every token a browser is allowed to see: the card families, no ground. */
const CARD_TOKENS = [
  '--dsw-alias-bg-layer-1',
  '--dsw-alias-bg-layer-2',
  '--dsw-alias-bg-overlay',
  '--dsw-alias-menu-group-header-fill',
  '--dsw-menu-surface-fill',
  '--dsw-specific-menu',
]

const UA = {
  electron:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ' +
    'DeepSeek Harness/0.2.3 Chrome/136.0.7103.177 Electron/35.1.4 Safari/537.36',
  macChrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ' +
    'Chrome/136.0.0.0 Safari/537.36',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ' +
    'Mobile/15E148 Safari/604.1',
  ipad:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) ' +
    'Version/18.4 Safari/605.1.15',
  android:
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) ' +
    'Chrome/136.0.0.0 Mobile Safari/537.36',
}

/**
 * Boot the plugin in a stubbed shell and return everything it touched.
 *
 * `platform` is what the desktop preload writes to `data-platform`; a browser
 * passes `undefined`, because nothing else ever sets it.
 */
function boot({
  platform = 'darwin',
  userAgent = UA.electron,
  maxTouchPoints = 0,
  shell = true,
  reduced = false,
  contrast = false,
  readyState = 'complete',
  stored = undefined,
  dark = false,
  locale = 'en',
} = {}) {
  const styles = new Set()
  const classes = new Set()
  const slots = []
  const tokenLayers = []
  const disposers = []
  const observers = []
  const queries = new Map()
  const listeners = new Map()
  const written = new Map()
  let element

  // The Client locale service: dictionary registration plus a bound translate
  // function that follows the active locale and falls back to English, as the
  // shipped runtime does. `locale` is the app's chosen language, independent
  // of the browser language in `navigator` below.
  let activeLocale = locale
  const dictionaries = new Map()
  const localeListeners = new Set()
  const boundTranslate = new Map()
  const localeService = {
    register(ns, dicts) {
      dictionaries.set(ns, dicts)
      for (const listener of localeListeners) listener()
      return () => {
        dictionaries.delete(ns)
      }
    },
    bind(ns) {
      if (!boundTranslate.has(ns)) {
        boundTranslate.set(ns, (key, params) => {
          const dicts = dictionaries.get(ns) ?? {}
          const chain = activeLocale === 'en' ? ['en'] : [activeLocale, 'en']
          let template = key
          for (const tag of chain) {
            if (dicts[tag]?.[key] !== undefined) {
              template = dicts[tag][key]
              break
            }
          }
          if (params === undefined) return template
          return template.replace(/\{(\w+)\}/g, (match, name) =>
            name in params ? String(params[name]) : match,
          )
        })
      }
      return boundTranslate.get(ns)
    },
    getLocale: () => ({ active: activeLocale, locales: [], revision: 0 }),
    subscribe(listener) {
      localeListeners.add(listener)
      return () => localeListeners.delete(listener)
    },
  }

  const store = new Map(stored === undefined ? [] : [[`dsh-quartz.settings`, stored]])

  const localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      store.set(key, value)
      written.set(key, value)
    },
    removeItem: (key) => store.delete(key),
  }

  const makeQuery = (query, matches) => ({
    query,
    matches,
    addEventListener(type, handler) {
      queries.set(`${query}:${type}`, { media: this, handler })
    },
    removeEventListener(type) {
      queries.delete(`${query}:${type}`)
    },
  })

  const bodyAttributes = new Set(dark ? ['data-ds-dark-theme'] : [])

  const document = {
    readyState,
    documentElement: {
      dataset: platform === undefined ? {} : { platform },
      style: {
        values: new Map(),
        setProperty(name, value) {
          this.values.set(name, value)
        },
        removeProperty(name) {
          this.values.delete(name)
        },
      },
      classList: {
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name),
      },
    },
    body: {
      hasAttribute: (name) => bodyAttributes.has(name),
    },
    head: {
      append(node) {
        styles.add(node)
      },
    },
    createElement() {
      element = {
        id: '',
        textContent: '',
        remove() {
          styles.delete(element)
        },
      }
      return element
    },
    querySelector: (selector) => (shell && selector.includes('centerCol') ? {} : null),
  }

  const React = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    Fragment: Symbol('fragment'),
    useState: (initial) => [initial, () => {}],
    useEffect: () => {},
  }

  const context = {
    document,
    navigator: { userAgent, maxTouchPoints, language: 'ru-RU' },
    localStorage,
    MutationObserver: class {
      constructor(callback) {
        this.callback = callback
        observers.push(this)
      }
      observe() {}
      disconnect() {
        this.disconnected = true
      }
    },
    window: {
      addEventListener(type, handler) {
        listeners.set(type, handler)
      },
      removeEventListener(type) {
        listeners.delete(type)
      },
      matchMedia: (query) =>
        makeQuery(query, query.includes('reduced-transparency') ? reduced : contrast),
      __ModuleLoader__: {
        load({ id, factory }) {
          context.loadedId = id
          context.plugin = factory(() => React)
        },
      },
    },
    console,
  }

  vm.createContext(context)
  vm.runInContext(source, context)

  const ctx = {
    effect(fn) {
      disposers.push(fn())
    },
    locale: localeService,
    theme: {
      overrideTokens(sourceId, tokens) {
        tokenLayers.push({ sourceId, tokens })
        return () => {
          tokenLayers.at(-1).released = true
        }
      },
    },
    slots: {
      inject(key, callback) {
        callback()
      },
      register(registration, Component) {
        slots.push({ registration, Component })
        return () => {}
      },
    },
  }

  context.plugin.apply(ctx)

  const byId = (id) => slots.find((slot) => slot.registration.id === id)
  const bySlot = (name) => slots.filter((slot) => slot.registration.name === name)

  return {
    context,
    root: document.documentElement,
    styles,
    classes,
    slots,
    tokenLayers,
    observers,
    queries,
    written,
    byId,
    bySlot,
    vars: () => document.documentElement.style.values,
    setLocale(id) {
      activeLocale = id
      for (const listener of localeListeners) listener()
    },
    getLocale: () => activeLocale,
    dictionaries,
    fire(type) {
      listeners.get(type)?.()
    },
    dispose() {
      for (const dispose of disposers) dispose()
    },
  }
}

/* ── Native: the Electron window on macOS ──────────────────────────────── */

test('loads under its package id', () => {
  assert.equal(boot().context.loadedId, 'dsh-quartz')
})

test('dark and light values are a pair on every token', () => {
  const { tokenLayers } = boot()
  assert.equal(tokenLayers.length, 1)
  const { tokens } = tokenLayers[0]
  assert.deepEqual(Object.keys(tokens).sort(), [
    '--dsw-alias-bg-base',
    '--dsw-alias-bg-layer-1',
    '--dsw-alias-bg-layer-2',
    '--dsw-alias-bg-overlay',
    '--dsw-alias-menu-group-header-fill',
    '--dsw-menu-surface-fill',
    '--dsw-specific-menu',
    '--dsw-specific-sidebar-fill',
    '--dsw-specific-sidebar-tint',
    '--dsw-specific-sidebar-wash-bottom',
    '--dsw-specific-sidebar-wash-bottom-clear',
    '--dsw-specific-sidebar-wash-top',
    '--dsw-specific-sidebar-wash-top-clear',
  ])
  for (const [name, pair] of Object.entries(tokens)) {
    assert.deepEqual(Object.keys(pair).sort(), ['dark', 'light'], name)
    assert.match(pair.light, /^(rgba\(\d+, \d+, \d+, [\d.]+\)|transparent)$/, name)
    assert.match(pair.dark, /^(rgba\(\d+, \d+, \d+, [\d.]+\)|transparent)$/, name)
  }
})

test('the ground is thick enough to read on, in both palettes', () => {
  const { tokens } = boot().tokenLayers[0]
  assert.equal(tokens['--dsw-alias-bg-base'].light, 'rgba(249, 250, 251, 0.654)')
  assert.equal(tokens['--dsw-alias-bg-base'].dark, 'rgba(21, 21, 23, 0.654)')
  assert.equal(tokens['--dsw-alias-bg-overlay'].light, 'rgba(255, 255, 255, 0.99)')
})

test('the reading area composites to the density the knob names', () => {
  // The column and the conversation root inside it are both filled with this
  // token. A token of 0.6 rendered as 0.84 and read as "never changed", so the
  // alpha is solved backwards: two layers of `a` must land on the setting.
  const { tokens } = boot().tokenLayers[0]
  const alpha = Number(tokens['--dsw-alias-bg-base'].light.split(', ').at(-1).slice(0, -1))
  const composite = 1 - (1 - alpha) ** 2
  assert.ok(Math.abs(composite - 0.88) < 0.002, `composite ${composite}`)
})

test('hierarchy runs heaviest to lightest, and popovers stay readable', () => {
  const { tokens } = boot().tokenLayers[0]
  const alpha = (token, mode) => Number(tokens[token][mode].split(', ').at(-1).slice(0, -1))
  for (const mode of ['light', 'dark']) {
    // The ground takes the knob; the sidebar is one step above it.
    assert.ok(alpha('--dsw-specific-sidebar-tint', mode) > alpha('--dsw-alias-bg-base', mode))
    // Everything raised is material that carries text, not a window into the
    // wallpaper: cards, nested cards, menus and popovers are all near-solid,
    // and a menu is densest of all.
    for (const token of [
      '--dsw-alias-bg-layer-1',
      '--dsw-alias-bg-layer-2',
      '--dsw-specific-menu',
      '--dsw-alias-bg-overlay',
    ]) {
      assert.ok(alpha(token, mode) >= 0.95, `${token} (${mode})`)
    }
    assert.ok(alpha('--dsw-alias-bg-layer-1', mode) > alpha('--dsw-alias-bg-layer-2', mode))
    assert.ok(alpha('--dsw-specific-menu', mode) > alpha('--dsw-alias-bg-layer-2', mode))
    assert.ok(alpha('--dsw-alias-bg-overlay', mode) >= alpha('--dsw-specific-menu', mode))
  }
})

test('a menu is opaque enough that nothing behind it can be read', () => {
  // Popovers are the one surface where text is the only content. Leaving them
  // translucent is what made every plugin popup a smudge over the conversation.
  const { tokens } = boot().tokenLayers[0]
  assert.equal(tokens['--dsw-specific-menu'].light, 'rgba(248, 249, 250, 0.97)')
  assert.equal(tokens['--dsw-specific-menu'].dark, 'rgba(48, 49, 54, 0.97)')
  // The alias the fill is defined from, and the sticky header inside a menu,
  // move with it — otherwise one bar in the menu would be translucent.
  for (const token of ['--dsw-menu-surface-fill', '--dsw-alias-menu-group-header-fill']) {
    assert.equal(tokens[token].light, tokens['--dsw-specific-menu'].light, token)
    assert.equal(tokens[token].dark, tokens['--dsw-specific-menu'].dark, token)
  }
})

test('raised surfaces are not part of the density knob', () => {
  // A thin and a thick setting must not move the cards: their legibility does
  // not depend on how much wallpaper the ground shows.
  const thin = boot({ stored: JSON.stringify({ opacity: 0.55 }) }).tokenLayers[0].tokens
  const thick = boot({ stored: JSON.stringify({ opacity: 0.99 }) }).tokenLayers[0].tokens
  for (const token of ['--dsw-alias-bg-layer-1', '--dsw-alias-bg-layer-2', '--dsw-specific-menu']) {
    assert.equal(thin[token].light, thick[token].light, token)
  }
  assert.notEqual(thin['--dsw-alias-bg-base'].light, thick['--dsw-alias-bg-base'].light)
})

test('the sidebar is one material, not a tint under a second translucent layer', () => {
  // macOS paints the sidebar from the tint under a four-stop wash gradient.
  // Overriding only the fill leaves that gradient in place, which is why the
  // sidebar stayed see-through while the columns changed.
  const { tokens } = boot().tokenLayers[0]
  for (const token of [
    '--dsw-specific-sidebar-wash-top',
    '--dsw-specific-sidebar-wash-top-clear',
    '--dsw-specific-sidebar-wash-bottom-clear',
    '--dsw-specific-sidebar-wash-bottom',
  ]) {
    assert.equal(tokens[token].light, 'transparent', token)
    assert.equal(tokens[token].dark, 'transparent', token)
  }
  assert.match(tokens['--dsw-specific-sidebar-tint'].light, /^rgba\(/)
})

test('Reduce Transparency and Increase Contrast both go near-solid', () => {
  for (const flags of [{ reduced: true }, { contrast: true }]) {
    const { tokens } = boot(flags).tokenLayers[0]
    assert.equal(tokens['--dsw-alias-bg-base'].light, 'rgba(249, 250, 251, 0.97)')
    assert.equal(tokens['--dsw-alias-bg-layer-2'].dark, 'rgba(44, 44, 46, 0.98)')
  }
})

test('an accessibility switch flips the layer without a reload', () => {
  const { tokenLayers, queries } = boot()
  assert.equal(tokenLayers.length, 1)
  const { media, handler } = queries.get('(prefers-reduced-transparency: reduce):change')
  assert.equal(typeof handler, 'function')
  media.matches = true
  handler()
  assert.equal(tokenLayers.length, 2)
  assert.equal(tokenLayers[0].released, true)
  assert.equal(tokenLayers[1].tokens['--dsw-alias-bg-base'].dark, 'rgba(21, 21, 23, 0.97)')
})

test('the native mark is what unlocks a clear canvas, and nothing else does', () => {
  const { styles, classes } = boot()
  assert.equal(classes.has('dsh-quartz-native'), true)
  const style = [...styles][0]
  assert.equal(style.id, 'dsh-quartz-style')
  assert.match(
    style.textContent,
    /html\.dsh-quartz-native,\s*\nhtml\.dsh-quartz-native body\s*\{\s*background: transparent;/,
  )
  // No rule anywhere keys off the OS alone: `data-platform='darwin'` is not a
  // selector this stylesheet contains.
  assert.doesNotMatch(style.textContent, /data-platform/)
  assert.match(style.textContent, /prefers-reduced-transparency: reduce/)
  assert.match(style.textContent, /--dsh-quartz-grain/)
  // The sidebar is painted by the plugin; the reading columns are not, because
  // a rule there would add a third translucent layer over the two the shell
  // already paints with the same token.
  assert.match(style.textContent, /\[class\*='sidebarCol'\] \{\s*\n\s*background-image: none !important;/)
  assert.doesNotMatch(style.textContent, /background-color: var\(--dsh-quartz-pane\)/)
})

test('the material variables are written on the root', () => {
  const { vars } = boot()
  assert.equal(vars().get('--dsh-quartz-sidebar'), 'rgba(249, 250, 251, 0.88)')
  // The seats that stack plugin rows over the conversation get their own dense
  // material, so a row there never sits on the ground's translucency.
  assert.equal(vars().get('--dsh-quartz-dock'), 'rgba(249, 250, 251, 0.94)')
  assert.equal(vars().get('--dsh-quartz-grain'), '0.018')
  // There is no blur knob: the window's vibrancy already blurs, and a second
  // radius could only smear what the density did not already hide.
  assert.equal(vars().has('--dsh-quartz-filter'), false)
})

test('the dark palette feeds the material variables too', () => {
  const { vars } = boot({ dark: true })
  assert.equal(vars().get('--dsh-quartz-sidebar'), 'rgba(21, 21, 23, 0.88)')
})

test('the finish is registered on the frame overlay, above the columns', () => {
  const booted = boot()
  const finish = booted.byId('dsh-quartz-finish')
  assert.equal(finish.registration.name, 'shell.overlay')
  assert.equal(finish.registration.order, 10)
  assert.equal(finish.Component().children.length, 3)
})

test('the seats that stack plugin rows over the conversation get their own material', () => {
  // `shell.bottom` and the composer dock take arbitrary plugin rows and put
  // them straight over the conversation. On the ground's translucency their
  // text and the transcript are the same colour; the row needs its own,
  // denser ground.
  const css = [...boot().styles][0].textContent
  for (const seat of ['shell.bottom', 'conversation.composer.dock']) {
    assert.match(css, new RegExp(`\\[data-slot='${seat.replace(/\./g, '\\.')}'\\]`), seat)
  }
  // The local token override is what reaches a row that paints itself with the
  // ground token — no `!important` on another plugin's content.
  assert.match(css, /--dsw-alias-bg-base: var\(--dsh-quartz-dock\)/)
  assert.match(css, /background-color: var\(--dsh-quartz-dock\)/)
  // The two `!important`s in the sheet retire the sidebar's wash gradient —
  // the plugin's own pane, not another plugin's content.
  assert.equal((css.match(/!important/g) ?? []).length, 2)
})

test('no material is blurred over plugin content', () => {
  // A backdrop-filter is a containing block for every descendant. Blur a row
  // that hosts plugin UI and the plugin's `position: fixed` popover stops
  // resolving against the viewport, then its host clips it: quota-strip's card
  // lives fixed inside a 30px strip with `overflow: hidden`, and the sheet
  // blurred that strip, so pressing a cell appeared to do nothing at all.
  const css = [...boot().styles][0].textContent
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.trim(),
    // A custom property named *backdrop-filter is a value, not a blur.
    body: body
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n'),
  }))
  const blurs = rules.filter(({ body }) => /(?<!-)backdrop-filter:/.test(body))
  assert.ok(blurs.length > 0, 'the sheet is expected to blur its own menus and controls')
  for (const { selector, body } of blurs) {
    assert.doesNotMatch(
      selector,
      /data-slot=|\[class\*=/,
      `a blur here becomes a containing block for someone else's popover: ${selector}`,
    )
    assert.match(selector, /dsh-quartz-/, `blur outside our own boxes: ${selector}`)
    assert.doesNotMatch(body, /!important/)
  }
})

test('the material is structural: it installs into an empty profile', () => {
  // The harness registers no other plugin, which is the point. Every rule is
  // either a shipped token or a seat the shell itself owns, so quartz dresses
  // a bare profile exactly as it dresses one with ten plugins in it.
  const booted = boot()
  assert.equal(booted.styles.size, 1)
  assert.equal(booted.classes.has('dsh-quartz-deep'), true)
  assert.deepEqual(
    booted.slots.map((slot) => `${slot.registration.name}:${slot.registration.id}`),
    ['shell.overlay:dsh-quartz-finish', 'settings.section:dsh-quartz', 'settings.section.icon:dsh-quartz'],
  )
  // The seats are styled whether or not anything occupies them.
  const css = [...booted.styles][0].textContent
  for (const seat of ['shell.bottom', 'conversation.composer.dock']) {
    assert.match(css, new RegExp(`\\[data-slot='${seat.replace(/\./g, '\\.')}'\\]`), seat)
  }
})

test('no rule names another plugin', () => {
  // A theme that reaches into one plugin is a theme that breaks when that
  // plugin renames a class, and it silently does nothing for the other nine.
  // Everything here targets shipped tokens, shipped slots, or our own boxes.
  const css = [...boot().styles][0].textContent
  for (const hook of [
    'data-quota',
    'dsh-quota',
    'data-runlist',
    'dsh-runlist',
    'dsh-notify',
    'dsh-session-timer',
    'dsh-cost-meter',
    'dsh-better-sidebar',
  ]) {
    assert.equal(css.includes(hook), false, `a rule leans on ${hook}`)
  }
})

test('a foreign row is never repositioned, hidden or clipped', () => {
  // Painting a row is a material decision. Moving it is not ours: an ancestor
  // that quietly gains `position` or `transform` changes what a plugin's own
  // fixed popover resolves against, which is how a working plugin disappears.
  const css = [...boot().styles][0].textContent
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.trim(),
    body,
  }))
  const foreign = rules.filter(({ selector }) => /data-slot=|\[class\*=/.test(selector))
  assert.ok(foreign.length > 0, 'the foreign rules are expected to exist')
  for (const { selector, body } of foreign) {
    assert.doesNotMatch(
      body,
      /(^|\n)\s*(position|overflow|overflow-x|overflow-y|transform|contain|will-change|inset|z-index)\s*:/,
      `this hands a plugin a new containing block or clips it: ${selector}`,
    )
    assert.doesNotMatch(body, /(?<![\w-])filter\s*:/, `filter creates a containing block too: ${selector}`)
  }
})

test('a menu keeps its own, shorter blur, in both shells', () => {
  // The shell ships 40px, which composites the page into a haze and reads as
  // "every popup is blurred". Density hides the backdrop; the radius only
  // shapes what is left. A browser menu paints the same page behind it, so
  // it needs the same radius; only a phone is left alone.
  const css = [...boot().styles][0].textContent
  assert.match(css, /--dsw-menu-backdrop-filter: blur\(28px\) saturate\(180%\)/)
  assert.match(css, /html\.dsh-quartz-native,\s*html\.dsh-quartz-web\s*\{[^}]*--dsw-menu-backdrop-filter/)
})

test('pane edges are marked once the shell has painted its frame', () => {
  assert.equal(boot().classes.has('dsh-quartz-deep'), true)
  assert.equal(boot({ shell: false }).classes.has('dsh-quartz-deep'), false)
})

/* ── Settings ──────────────────────────────────────────────────────────── */

test('the settings page and its icon sit in the Settings dialog, not over the app', () => {
  const native = boot()
  const section = native.byId('dsh-quartz')
  assert.equal(section.registration.name, 'settings.section')
  assert.equal(section.registration.label(), 'Glass')
  assert.equal(section.registration.locale, 'dsh-quartz')
  // The nav glyph is a separate list slot and pairs with the page by the same
  // id — the settings shell renders it with `only: <section id>`.
  const [icon] = native.bySlot('settings.section.icon')
  assert.equal(icon.registration.id, section.registration.id)
  assert.equal(icon.Component({ size: 16 }).props.width, 16)
  // Nothing floats over the app any more: the panel and its footer button are
  // gone, and the finish is the only other thing on the frame overlay.
  assert.equal(native.bySlot('sidebar.footer.action').length, 0)
  assert.deepEqual(
    native.bySlot('shell.overlay').map((slot) => slot.registration.id),
    ['dsh-quartz-finish'],
  )
  // A browser has no material: every control there would change nothing.
  const web = boot({ platform: undefined, userAgent: UA.macChrome })
  assert.equal(web.bySlot('settings.section').length, 0)
  assert.equal(web.bySlot('settings.section.icon').length, 0)
})

/** The page's rows, in order. */
const fieldsOf = (tree) => tree.children.filter((child) => child?.props?.className === 'dsh-quartz-field')

/** The page's heading, which carries the plugin's own localized title. */
const titleOf = (tree) => tree.children[0].children[0].children[0]

test('settings copy follows the app locale, not the browser language', () => {
  // The test navigator is ru-RU. The app is in English, so the page and its
  // navigation label must be English: the plugin is international and must
  // not infer its language from the user's browser.
  const english = boot({ locale: 'en' })
  assert.equal(english.context.navigator.language, 'ru-RU')
  assert.equal(english.byId('dsh-quartz').registration.label(), 'Glass')
  assert.equal(titleOf(english.byId('dsh-quartz').Component()), 'Quartz glass')

  const russian = boot({ locale: 'ru' })
  assert.equal(russian.byId('dsh-quartz').registration.label(), 'Стекло')
  assert.equal(titleOf(russian.byId('dsh-quartz').Component()), 'Стекло Quartz')

  // A language without its own dictionary uses the English fallback rather
  // than showing raw keys or a different language.
  const chinese = boot({ locale: 'zh' })
  assert.equal(chinese.byId('dsh-quartz').registration.label(), 'Glass')
  assert.equal(titleOf(chinese.byId('dsh-quartz').Component()), 'Quartz glass')
})

test('the dictionaries are registered with the locale service and switch live', () => {
  const booted = boot()
  const dictionaries = booted.dictionaries.get('dsh-quartz')
  assert.deepEqual(Object.keys(dictionaries).sort(), ['en', 'ru'])
  assert.equal(booted.byId('dsh-quartz').registration.label(), 'Glass')

  booted.setLocale('ru')
  assert.equal(booted.byId('dsh-quartz').registration.label(), 'Стекло')
  assert.equal(titleOf(booted.byId('dsh-quartz').Component()), 'Стекло Quartz')

  booted.setLocale('en')
  assert.equal(booted.byId('dsh-quartz').registration.label(), 'Glass')
  assert.equal(titleOf(booted.byId('dsh-quartz').Component()), 'Quartz glass')
})

test('the page draws a slider per value and a switch for the finish', () => {
  const page = boot().byId('dsh-quartz').Component()
  const fields = fieldsOf(page)
  assert.equal(fields.length, 3)

  const density = fields[0].children[1]
  assert.equal(density.props.type, 'range')
  assert.equal(density.props.value, 0.88)
  // The filled part of the track is written per value, so one element paints
  // both the well and the fill — no second div to keep in step.
  assert.equal(density.props.style['--dsh-quartz-fill'], '75%')

  const grain = fields[1].children[1]
  assert.equal(grain.props.type, 'range')
  assert.equal(grain.props.style['--dsh-quartz-fill'], '30%')

  const finish = fields[2].children[0].children[0].children[1]
  assert.equal(finish.props.role, 'switch')
  assert.equal(finish.props['aria-checked'], true)
  assert.equal(finish.children[0].props.className, 'dsh-quartz-switch-knob')
})

test('a slider recomposes the material live and persists it', () => {
  const booted = boot()
  const density = fieldsOf(booted.byId('dsh-quartz').Component())[0].children[1]
  density.props.onChange({ target: { value: '0.6' } })

  assert.equal(booted.tokenLayers.length, 2)
  assert.equal(booted.tokenLayers[0].released, true)
  assert.equal(booted.tokenLayers[1].tokens['--dsw-alias-bg-base'].dark, 'rgba(21, 21, 23, 0.368)')
  assert.equal(booted.vars().get('--dsh-quartz-sidebar'), 'rgba(249, 250, 251, 0.6)')
  const stored = JSON.parse(booted.written.get('dsh-quartz.settings'))
  assert.equal(stored.opacity, 0.6)
})

test('the finish switch turns the sweep and the lit rim off', () => {
  const booted = boot()
  const finish = fieldsOf(booted.byId('dsh-quartz').Component())[2].children[0].children[0].children[1]
  finish.props.onClick()
  assert.equal(booted.vars().get('--dsh-quartz-sheen'), '0')
  assert.equal(booted.vars().get('--dsh-quartz-rim'), 'transparent')
  assert.equal(JSON.parse(booted.written.get('dsh-quartz.settings')).finish, false)
})

test('reset returns every knob to the shipped material', () => {
  const booted = boot({ stored: JSON.stringify({ opacity: 0.6, grain: 0.04, finish: false }) })
  const foot = booted.byId('dsh-quartz').Component().children.at(-1)
  assert.equal(foot.props.className, 'dsh-quartz-foot')
  foot.children[0].props.onClick()
  assert.equal(booted.vars().get('--dsh-quartz-sidebar'), 'rgba(249, 250, 251, 0.88)')
  assert.equal(booted.vars().get('--dsh-quartz-grain'), '0.018')
  assert.equal(booted.vars().get('--dsh-quartz-sheen'), '0.05')
  const stored = JSON.parse(booted.written.get('dsh-quartz.settings'))
  assert.deepEqual(stored, { opacity: 0.88, grain: 0.018, finish: true })
})

test('a stored choice is applied at boot', () => {
  const booted = boot({ stored: JSON.stringify({ opacity: 0.6, grain: 0.04, finish: false }) })
  assert.equal(booted.tokenLayers[0].tokens['--dsw-alias-bg-base'].light, 'rgba(249, 250, 251, 0.368)')
  assert.equal(booted.vars().get('--dsh-quartz-grain'), '0.04')
  // The finish toggle turns the sweep and the lit rim off.
  assert.equal(booted.vars().get('--dsh-quartz-sheen'), '0')
  assert.equal(booted.vars().get('--dsh-quartz-rim'), 'transparent')
})

test('a blur value left in an old store is dropped, not resurrected', () => {
  // 0.2.x tuned its own \`backdrop-filter\` and stored a radius. The knob is
  // gone because the window already blurs; keeping the value would leave dead
  // state that a future reader would mistake for a feature.
  const booted = boot({ stored: JSON.stringify({ opacity: 0.88, grain: 0.018, blur: 12, finish: true }) })
  assert.equal(booted.vars().has('--dsh-quartz-filter'), false)
  assert.doesNotMatch([...booted.styles][0].textContent, /--dsh-quartz-filter/)
})

test('a hand-edited store cannot produce an invalid material', () => {
  const booted = boot({
    stored: JSON.stringify({ opacity: 4, grain: -1, blur: 900, finish: 'yes' }),
  })
  assert.equal(booted.vars().get('--dsh-quartz-sidebar'), 'rgba(249, 250, 251, 0.99)')
  assert.equal(booted.vars().get('--dsh-quartz-grain'), '0')
  assert.equal(booted.vars().get('--dsh-quartz-sheen'), '0.05')
})

test('a corrupt store falls back to the shipped defaults', () => {
  const booted = boot({ stored: '{not json' })
  assert.equal(booted.vars().get('--dsh-quartz-sidebar'), 'rgba(249, 250, 251, 0.88)')
})

/* ── Web: a browser tab ────────────────────────────────────────────────── */

test('a browser gets the cards and keeps its background', () => {
  const web = boot({ platform: undefined, userAgent: UA.macChrome })
  // No OS material behind a tab, so nothing is allowed to thin the ground:
  // there is nothing behind it to reveal, and the density knob would be a
  // switch that changes nothing.
  assert.equal(web.classes.has('dsh-quartz-native'), false)
  assert.equal(web.classes.has('dsh-quartz-web'), true)
  // What a tab does get is the half of the layer that is a legibility rule:
  // cards, overlays and menus carry text, and every plugin in the page reads
  // those same tokens, so a popover has to read here as it does in the shell.
  assert.equal(web.tokenLayers.length, 1)
  const { tokens } = web.tokenLayers[0]
  assert.equal(tokens['--dsw-alias-bg-base'], undefined)
  assert.equal(tokens['--dsw-specific-sidebar-tint'], undefined)
  assert.equal(tokens['--dsw-specific-sidebar-fill'], undefined)
  for (const token of [
    '--dsw-alias-bg-layer-1',
    '--dsw-alias-bg-layer-2',
    '--dsw-alias-bg-overlay',
    '--dsw-specific-menu',
    '--dsw-menu-surface-fill',
    '--dsw-alias-menu-group-header-fill',
  ]) {
    const alpha = Number(tokens[token].light.split(', ').at(-1).slice(0, -1))
    assert.ok(alpha >= 0.95, `${token} is a card, not a window: ${tokens[token].light}`)
  }
  // Everything that is not a background still lands.
  assert.equal(web.styles.size, 1)
  assert.equal(web.slots.length, 1)
  assert.equal(web.classes.has('dsh-quartz-deep'), true)
  // The grain exists only where a material sits under it: on an opaque fill it
  // is invisible, and a full-viewport soft-light layer is not free.
  assert.equal(web.slots[0].Component().children.length, 2)
  const css = [...web.styles][0].textContent
  // The only background rule is scoped to the native mark, which this page
  // does not carry, so it can never match here.
  assert.match(css, /html\.dsh-quartz-native/)
})

test('a macOS browser is not the desktop shell, even if it claimed the marker', () => {
  // A page cannot set `data-platform` itself, but if it ever could, the
  // Electron agent would still be missing and the background would stay put.
  const web = boot({ platform: 'darwin', userAgent: UA.macChrome })
  assert.equal(web.classes.has('dsh-quartz-native'), false)
  assert.equal(web.classes.has('dsh-quartz-web'), true)
  // Cards only: the ground is still the page's own.
  assert.deepEqual(Object.keys(web.tokenLayers[0].tokens).sort(), CARD_TOKENS)
})

test('Electron outside macOS keeps the background too', () => {
  // The shell's Windows branch creates the window with an opaque fallback
  // fill, so there is no material to reveal there either.
  const web = boot({ platform: 'win32' })
  assert.equal(web.classes.has('dsh-quartz-native'), false)
  // Cards only, and no ground token to thin.
  assert.deepEqual(Object.keys(web.tokenLayers[0].tokens).sort(), CARD_TOKENS)
  assert.equal(web.styles.size, 1)
  assert.equal(web.slots.length, 1)
})

/* ── Mobile: the app's WebView and every phone browser ─────────────────── */

test('a phone or tablet gets nothing at all', () => {
  for (const [label, env] of [
    ['iphone', { platform: undefined, userAgent: UA.iphone }],
    ['android', { platform: undefined, userAgent: UA.android }],
    ['ipad (Macintosh agent, touch screen)', { platform: undefined, userAgent: UA.ipad, maxTouchPoints: 5 }],
    // The mobile app's WebView opens the host's own web version, so the plugin
    // does run there. Even with a desktop-looking agent and the marker present,
    // the phone test comes first and nothing is registered.
    ['spoofed desktop agent', { platform: 'darwin', userAgent: UA.electron, maxTouchPoints: 5 }],
  ]) {
    const mobile = boot(env)
    assert.equal(mobile.styles.size, 0, `${label}: stylesheet`)
    assert.equal(mobile.slots.length, 0, `${label}: finish`)
    assert.equal(mobile.tokenLayers.length, 0, `${label}: tokens`)
    assert.equal(mobile.observers.length, 0, `${label}: observers`)
    assert.equal(mobile.classes.size, 0, `${label}: marks`)
  }
})

test('the decision is readable on the root, so a phone can be diagnosed', () => {
  for (const [env, expected] of [
    [{}, 'native'],
    [{ platform: undefined, userAgent: UA.macChrome }, 'web'],
    [{ platform: undefined, userAgent: UA.iphone }, 'mobile'],
  ]) {
    const booted = boot(env)
    assert.equal(booted.root.dataset.dshQuartz, expected)
  }
})

/* ── Boot order ─────────────────────────────────────────────────────────── */

test('a shell that mounts mid-parse waits for the preload marker', () => {
  // `markDocumentPlatform` writes `data-platform` on DOMContentLoaded, and a
  // client plugin can mount before that. Reading the marker too early would
  // classify the desktop window as a browser and drop the material entirely.
  const early = boot({ readyState: 'loading' })
  assert.equal(early.styles.size, 0)
  assert.equal(early.classes.size, 0)
  assert.equal(early.tokenLayers.length, 0)
  early.fire('DOMContentLoaded')
  assert.equal(early.classes.has('dsh-quartz-native'), true)
  assert.equal(early.tokenLayers.length, 1)
  assert.equal(early.root.dataset.dshQuartz, 'native')
})

test('a browser is never made to wait', () => {
  const early = boot({ readyState: 'loading', platform: undefined, userAgent: UA.macChrome })
  assert.equal(early.classes.has('dsh-quartz-web'), true)
  assert.equal(early.styles.size, 1)
})

/* ── Teardown ──────────────────────────────────────────────────────────── */

test('dispose releases the stylesheet, the token layer and the marks', () => {
  const booted = boot()
  booted.dispose()
  assert.equal(booted.styles.size, 0)
  assert.equal(booted.tokenLayers[0].released, true)
  assert.equal(booted.classes.has('dsh-quartz-deep'), false)
  assert.equal(booted.classes.has('dsh-quartz-native'), false)
})
