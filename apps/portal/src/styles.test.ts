// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from '@tailwindcss/node'
import { describe, expect, it } from 'vitest'

const src = import.meta.dirname
const stylesheet = readFileSync(join(src, 'styles.css'), 'utf8')

/**
 * The application's source files, tests and type declarations aside, and the style of the map,
 * whose MapLibre properties, such as `text-color`, share their words with utilities.
 */
const sources = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter(
  (path) =>
    /\.tsx?$/.test(path) &&
    !/\.(test|d)\.tsx?$/.test(path) &&
    !path.endsWith('conventions/model/map-style.ts'),
)

/** A utility that takes a color or a radius from the theme. */
const themed =
  /^-?(bg|text|border(-[xytrblse])?|outline|ring|ring-offset|divide|fill|stroke|decoration|caret|shadow|rounded(-[a-z]{1,2})?)-[a-z]/

/**
 * The utility of a class: its last segment, without variants or the important mark. A piece of
 * an arbitrary variant split off at a quote may close more brackets than it opens.
 */
function utilityOf(className: string) {
  let depth = 0
  let start = 0
  for (const [index, char] of [...className].entries()) {
    if (char === '[' || char === '(') depth++
    else if (char === ']' || char === ')') depth--
    else if (char === ':' && depth <= 0) start = index + 1
  }
  return className.slice(start).replace(/^!|!$/g, '')
}

/** Each themed utility the sources name, with the first file naming it. */
function themedUtilities() {
  const found = new Map<string, string>()
  for (const path of sources) {
    const code = readFileSync(join(src, path), 'utf8')
    for (const className of code.split(/[\s"'`{}<>;,]+/)) {
      const utility = utilityOf(className)
      // An arbitrary value names no token.
      if (themed.test(utility) && !utility.includes('[') && !found.has(utility)) {
        found.set(utility, path)
      }
    }
  }
  return found
}

/** The text between the braces of the first block that opens with `prelude`, nested ones in it. */
function blockOf(css: string, prelude: string) {
  const open = css.indexOf('{', css.indexOf(`${prelude} {`))
  let depth = 0
  for (let index = open; open >= 0 && index < css.length; index++) {
    if (css[index] === '{') depth++
    else if (css[index] === '}' && --depth === 0) return css.slice(open + 1, index)
  }
  return ''
}

/**
 * The core of a stylesheet, the tokens the three applications share: the custom properties of its
 * first `@theme inline` block, of `:root` and of `.dark`, each as `block name: value`. The tokens
 * one application alone needs stand in a `@theme inline` block of their own, after the core.
 */
function coreOf(css: string) {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return ['@theme inline', '\n:root', '\n.dark']
    .flatMap((prelude) =>
      [...blockOf(code, prelude).matchAll(/(--[\w\\.-]+)\s*:\s*([^;]+);/g)].map(
        ([, name = '', value = '']) => `${prelude.trim()} ${name}: ${value.replace(/\s+/g, ' ')}`,
      ),
    )
    .sort()
}

/** The stylesheet of another of the applications. */
function stylesheetOf(app: string) {
  return readFileSync(join(src, '..', '..', app, 'src', 'styles.css'), 'utf8')
}

/**
 * What the given classes build on screen, as one line for each declaration: its at-rules, its
 * selector with the class written `&`, the property and its value. A token's var() takes the
 * token's value and a calc() of numbers its result, so a class of the numeric scale reads as the
 * length it builds. A media query reads at the default font size, a rem as 16px, as a browser
 * reads it unless the visitor set another. `flex` reads as its three longhands, of which one at
 * its initial value is left out: nothing else on those elements sets it.
 */
async function rendered(groups: string[][]) {
  const compiler = await compile(stylesheet, { base: src, onDependency: () => {} })
  const css = compiler.build(groups.flat())

  const tokens = new Map<string, string>()
  for (const [, name = '', value = ''] of css.matchAll(/(--[\w-]+):\s*([^;{}]+);/g)) {
    if (!tokens.has(name)) tokens.set(name, value.trim())
  }
  const resolve = (value: string) => {
    let resolved = value
    for (let before = ''; before !== resolved;) {
      before = resolved
      resolved = resolved.replace(/var\((--[\w-]+)\)/g, (call, name: string) => {
        return tokens.get(name) ?? call
      })
    }
    return resolved
      .replace(/calc\(\s*([\d.]+)\s*\/\s*([\d.]+)\s*\*\s*100%\s*\)/g, (_, part, whole) => {
        return `${(Number(part) / Number(whole)) * 100}%`
      })
      .replace(/calc\(\s*(-?[\d.]+)([a-z%]*)\s*\*\s*(-?[\d.]+)([a-z%]*)\s*\)/g, (...match) => {
        const [, left, leftUnit, right, rightUnit] = match as string[]
        return `${Number(left) * Number(right)}${leftUnit || rightUnit}`
      })
      .replace(/\s*,\s*/g, ',')
      .replace(/\s+/g, ' ')
      .trim()
  }

  // Each declaration of the utilities layer under the preludes of the blocks it sits in.
  const declarations: { under: string[]; property: string; value: string }[] = []
  const stack: string[] = []
  let text = ''
  for (const char of blockOf(css, '@layer utilities')) {
    if (char === '{') {
      stack.push(text.trim())
      text = ''
    } else if (char === ';' || char === '}') {
      const colon = text.indexOf(':')
      if (colon > 0) {
        const property = text.slice(0, colon).trim()
        declarations.push({ under: [...stack], property, value: resolve(text.slice(colon + 1)) })
      }
      text = ''
      if (char === '}') stack.pop()
    } else text += char
  }

  const initial: Record<string, string> = {
    'flex-grow': '0',
    'flex-shrink': '1',
    'flex-basis': 'auto',
  }
  return groups.map((classes) => {
    const lines = new Set<string>()
    for (const name of classes) {
      const escaped = name.replace(/[^\w-]/g, (char) => `\\${char}`)
      const own = new RegExp(`^\\.${escaped.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')}(?![\\w\\\\-])`)
      for (const { under, property, value } of declarations) {
        const at: string[] = []
        let selector: string | null = null
        for (const prelude of under) {
          if (prelude.startsWith('@')) {
            at.push(prelude.replace(/([\d.]+)rem\b/g, (_, rem) => `${Number(rem) * 16}px`))
          } else if (prelude.startsWith('&') && selector !== null) {
            selector = prelude.replace('&', selector)
          } else if (own.test(prelude)) selector = prelude.replace(own, '&')
          else {
            selector = null
            break
          }
        }
        if (selector === null) continue
        const where = [...at, selector].join(' ')
        const longhands =
          property === 'flex'
            ? ['flex-grow', 'flex-shrink', 'flex-basis'].map((longhand, index) => {
                return [longhand, value.split(' ')[index] ?? ''] as const
              })
            : [[property, value] as const]
        for (const [longhand, part] of longhands) {
          if (initial[longhand] !== part) lines.add(`${where} { ${longhand}: ${part} }`)
        }
      }
    }
    return [...lines].sort()
  })
}

/**
 * The arbitrary values, palette colors and dark variants the portal's screens held, each with what
 * replaced it: a token or a utility of the stylesheet, the numeric scale or a fraction.
 */
const replaced: [before: string, after: string][] = [
  // A QR code on white in both themes, and a chosen card and its tab.
  ['bg-white', 'bg-qr'],
  ['bg-highlight text-highlight-foreground dark:border-highlight', 'index-tab-chosen'],
  ['bg-tint dark:border-transparent', 'index-card-chosen'],
  // The type sizes between Tailwind's own.
  ['text-[0.8125rem]', 'text-2sm'],
  ['text-[0.90625rem]', 'text-md'],
  ['text-[0.9375rem]', 'text-2md'],
  ['lg:text-[0.9375rem]', 'lg:text-2md'],
  ['text-[1.0625rem]', 'text-3md'],
  ['text-[1.625rem]', 'text-2.5xl'],
  ['lg:leading-[1.1]', 'lg:leading-display'],
  ['lg:tracking-[-0.02em]', 'lg:tracking-display'],
  ['lg:leading-[1.15]', 'lg:leading-heading'],
  ['lg:tracking-[-0.01em]', 'lg:tracking-heading'],
  // The radii, of the scale `--radius` sets.
  ['rounded-[0.875rem]', 'rounded-xl'],
  ['rounded-tl-[0.875rem]', 'rounded-tl-xl'],
  ['after:rounded-[0.875rem]', 'after:rounded-xl'],
  ['lg:rounded-[1.125rem]', 'lg:rounded-2xl'],
  ['rounded-[7px]', 'rounded-mark'],
  ['rounded-[0.625rem]', 'rounded-lg'],
  // Spacing and sizes.
  ['gap-[0.3125rem]', 'gap-1.25'],
  ['gap-[0.1875rem]', 'gap-0.75'],
  ['size-[0.8125rem]', 'size-3.25'],
  ['pb-[0.8125rem]', 'pb-3.25'],
  ['lg:min-h-[30rem]', 'lg:min-h-120'],
  ['lg:max-w-[42.5rem]', 'lg:max-w-170'],
  ['lg:max-w-[23.75rem]', 'lg:max-w-95'],
  ['max-h-[64%]', 'max-h-16/25'],
  ['max-w-[70%]', 'max-w-7/10'],
  ['px-[clamp(1rem,4vw,2.5rem)]', 'px-gutter'],
  ['-mx-[clamp(1rem,4vw,2.5rem)]', '-mx-gutter'],
  ['max-h-[calc(100dvh-2rem)]', 'max-h-dialog'],
  ['min-[420px]:grid-cols-2', 'xs:grid-cols-2'],
  ['[overflow-wrap:anywhere]', 'wrap-anywhere'],
  // Aspect ratios.
  ['aspect-[4/3]', 'aspect-4/3'],
  ['aspect-[3/1]', 'aspect-3/1'],
  ['sm:aspect-[16/9]', 'sm:aspect-16/9'],
  ['sm:aspect-[16/10]', 'sm:aspect-16/10'],
  ['lg:aspect-[21/9]', 'lg:aspect-21/9'],
  // Flex items that wrap below one another when their basis no longer fits.
  ['lg:flex-[999_1_35rem]', 'lg:grow-999 lg:basis-140'],
  ['lg:flex-[999_1_32.5rem]', 'lg:grow-999 lg:basis-130'],
  ['lg:flex-[999_1_28rem]', 'lg:grow-999 lg:basis-112'],
  ['lg:flex-[999_1_17.5rem]', 'lg:grow-999 lg:basis-70'],
  ['lg:flex-[1_1_30rem]', 'lg:grow lg:basis-120'],
  ['lg:flex-[1_1_20rem]', 'lg:grow lg:basis-80'],
  ['lg:flex-[1_1_18rem]', 'lg:grow lg:basis-72'],
  ['lg:flex-[1_1_17.5rem]', 'lg:grow lg:basis-70'],
  ['lg:flex-[0_0_12.5rem]', 'lg:shrink-0 lg:basis-50'],
  // Grid templates.
  ['grid-cols-[repeat(auto-fill,minmax(min(15rem,100%),1fr))]', 'grid-cols-tickets'],
  ['grid-cols-[repeat(auto-fit,minmax(min(18rem,100%),1fr))]', 'grid-cols-contacts'],
  ['lg:grid-cols-[repeat(auto-fill,minmax(20rem,1fr))]', 'lg:grid-cols-editions'],
  ['lg:grid-cols-[minmax(18.75rem,23.75rem)_minmax(0,1fr)]', 'lg:grid-cols-editions-map'],
  ['grid-cols-[6.5rem_minmax(0,1fr)]', 'grid-cols-key-dates'],
  ['grid-cols-[6.5rem_minmax(0,1fr)]', 'grid-cols-quantity-first'],
  ['grid-cols-[minmax(0,1fr)_6.5rem]', 'grid-cols-quantity-last'],
  ['grid-cols-[auto_1fr]', 'grid-cols-terms'],
  ['grid-cols-[auto_minmax(0,1fr)]', 'grid-cols-facts'],
  ['grid-cols-[minmax(0,1fr)_auto]', 'grid-cols-trailing'],
]

describe('styles.css', () => {
  it('names its tokens as shadcn/ui components read them', () => {
    const tokens = [
      'background',
      'foreground',
      'card',
      'card-foreground',
      'popover',
      'popover-foreground',
      'primary',
      'primary-foreground',
      'secondary',
      'secondary-foreground',
      'muted',
      'muted-foreground',
      'accent',
      'accent-foreground',
      'destructive',
      'border',
      'input',
      'ring',
      'radius',
    ]
    for (const token of tokens) expect(stylesheet).toMatch(new RegExp(`^\\s*--${token}:`, 'm'))
  })

  // A family no @font-face of the stylesheet declares falls back to whatever the visitor's system
  // holds, and one without Polish letters mixes two fonts in a Polish word.
  it('loads every font family its tokens name, with the Polish letters', async () => {
    const compiler = await compile(stylesheet, { base: src, onDependency: () => {} })
    const css = compiler.build([])
    const faces = [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map(([, body = '']) => ({
      family: /font-family:\s*['"]?([^'";]+)/.exec(body)?.[1],
      ranges: (/unicode-range:\s*([^;]+)/.exec(body)?.[1] ?? 'U+0-10FFFF').split(','),
    }))
    const covers = (range: string, codePoint: number) => {
      const [, from = '', to = from] = /U\+([0-9a-f]+)(?:-([0-9a-f]+))?/i.exec(range) ?? []
      return codePoint >= parseInt(from, 16) && codePoint <= parseInt(to, 16)
    }
    const tokens = [...stylesheet.matchAll(/^\s*--font-(sans|serif|mono):\s*['"]?([^'",;]+)/gm)]
    expect(new Set(tokens.map(([, token]) => token))).toEqual(new Set(['sans', 'serif', 'mono']))
    for (const family of new Set(tokens.map(([, , family]) => family))) {
      const own = faces.filter((face) => face.family === family)
      expect(own, family).not.toEqual([])
      for (const letter of 'ąćęłńóśźżĄĆĘŁŃÓŚŹŻ') {
        const codePoint = letter.codePointAt(0)!
        expect(
          own.some((face) => face.ranges.some((range) => covers(range, codePoint))),
          `${family} ${letter}`,
        ).toBe(true)
      }
    }
  })

  // WCAG 2.1 AA asks 4.5:1 of text (docs/PRODUCT.md, Design and public image). `text-primary`
  // reads `--text-color-primary` before `--color-primary`, so a link can be darker than a button.
  it('keeps every text token at 4.5:1 against the surface it sits on, in both themes', async () => {
    const compiler = await compile(stylesheet, { base: src, onDependency: () => {} })
    expect(compiler.build(['text-primary'])).toMatch(
      /\.text-primary\s*{\s*color: var\(--primary-text\)/,
    )

    const block = (selector: string) =>
      Object.fromEntries(
        [
          ...(stylesheet.split(`\n${selector} {`)[1]?.split('\n}')[0] ?? '').matchAll(
            /--([\w-]+):\s*([^;]+);/g,
          ),
        ].map(([, name = '', value = '']) => [name, value]),
      )
    const light = block(':root')
    const themes = { light, dark: { ...light, ...block('.dark') } }

    /** The linear sRGB channels of an `oklch(L C h)` token. */
    const linear = (tokens: Record<string, string>, name: string) => {
      let value = tokens[name] ?? ''
      for (let reference; (reference = /^var\(--([\w-]+)\)$/.exec(value));)
        value = tokens[reference[1] ?? ''] ?? ''
      const [l = NaN, c = NaN, h = NaN] = (/^oklch\(([^)/]+)\)$/.exec(value)?.[1] ?? '')
        .trim()
        .split(/\s+/)
        .map(Number)
      const [a, b] = [c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)]
      const lms = [
        l + 0.3963377774 * a + 0.2158037573 * b,
        l - 0.1055613458 * a - 0.0638541728 * b,
        l - 0.0894841775 * a - 1.291485548 * b,
      ].map((x) => x ** 3)
      const [x = 0, y = 0, z = 0] = lms
      return [
        4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
        -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
        -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
      ].map((channel) => Math.min(1, Math.max(0, channel)))
    }

    const encode = (u: number) => (u <= 0.0031308 ? 12.92 * u : 1.055 * u ** (1 / 2.4) - 0.055)
    const decode = (u: number) => (u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4)

    /**
     * The relative luminance of a token, or of `token/percent`: the token at that opacity over the
     * background, as a utility such as `hover:bg-primary/80` paints it.
     */
    const luminance = (tokens: Record<string, string>, surface: string) => {
      const [name = '', percent] = surface.split('/')
      let rgb = linear(tokens, name)
      if (percent !== undefined) {
        const alpha = Number(percent) / 100
        const under = linear(tokens, 'background')
        rgb = rgb.map((u, i) => decode(alpha * encode(u) + (1 - alpha) * encode(under[i] ?? 0)))
      }
      const [r = 0, g = 0, b = 0] = rgb
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }

    // The translucent fills are those of shadcn/ui's buttons and badges and their hovers; a third
    // entry names the one theme that paints the fill.
    const pairs = [
      ['foreground', 'background'],
      ['card-foreground', 'card'],
      ['popover-foreground', 'popover'],
      ['primary-foreground', 'primary'],
      ['primary-foreground', 'primary/80'],
      ['primary-text', 'background'],
      ['primary-text', 'card'],
      ['secondary-foreground', 'secondary'],
      ['secondary-foreground', 'secondary/80'],
      ['muted-foreground', 'background'],
      ['muted-foreground', 'muted'],
      ['accent-foreground', 'accent'],
      ['destructive', 'background'],
      ['destructive', 'card'],
      ['destructive', 'destructive/10', 'light'],
      ['destructive', 'destructive/20'],
      ['destructive', 'destructive/30', 'dark'],
      ['sidebar-foreground', 'sidebar'],
      ['sidebar-primary-foreground', 'sidebar-primary'],
      ['sidebar-accent-foreground', 'sidebar-accent'],
      ['plate-foreground', 'plate'],
      ['highlight-foreground', 'highlight'],
      // What the plate names as chosen stands on it in the mustard.
      ['highlight', 'plate'],
      // What an attendee chose sits on the tint: a liked item's title, its details, its mark.
      ['foreground', 'tint'],
      ['primary-text', 'tint'],
      ['muted-foreground', 'tint'],
      ['muted-foreground', 'card'],
      ['mark', 'background'],
      ['mark', 'card'],
      ['mark', 'tint'],
    ]
    const short: string[] = []
    for (const [theme, tokens] of Object.entries(themes)) {
      for (const [text = '', surface = '', only = theme] of pairs) {
        if (only !== theme) continue
        const [high, low] = [luminance(tokens, text), luminance(tokens, surface)].sort(
          (p, q) => q - p,
        )
        const ratio = ((high ?? 0) + 0.05) / ((low ?? 0) + 0.05)
        if (!(ratio >= 4.5)) short.push(`${theme} ${text} on ${surface}: ${ratio.toFixed(2)}`)
      }
    }
    expect(short).toEqual([])
  })

  // A page as short as the window and a longer one keep the same width: nothing moves between them.
  it("always shows the page's scrollbar, in the colors of the theme", async () => {
    const compiler = await compile(stylesheet, { base: src, onDependency: () => {} })
    const css = compiler.build([])
    const rule = (selector: string) =>
      new RegExp(`(^|\\n)\\s*${selector.replace('.', '\\.')} \\{[^}]*`).exec(css)?.[0] ?? ''

    expect(rule('html')).toMatch(/overflow-y: scroll;/)
    expect(rule('html')).toMatch(/scrollbar-color: var\(--input\) var\(--background\);/)
    expect(rule(':root')).toMatch(/color-scheme: light;/)
    expect(rule('.dark')).toMatch(/color-scheme: dark;/)
  })

  // Tailwind drops a class it cannot build without a word: a token renamed or removed, or a
  // default palette color, would leave its element unstyled.
  it('builds every color and radius utility the sources name', async () => {
    const compiler = await compile(stylesheet, { base: src, onDependency: () => {} })
    let css = compiler.build([])
    const unknown: string[] = []
    for (const [utility, path] of themedUtilities()) {
      const before = css
      css = compiler.build([utility])
      if (css === before) unknown.push(`${utility} (${path})`)
    }
    expect(unknown).toEqual([])
  })

  // A screen takes its colors, sizes, radii and layouts from the tokens and the numeric scale
  // (docs/ARCHITECTURE.md, Frontends). What replaced a class of a screen's own builds what the class
  // did, so the change changed nothing on screen.
  it('builds what replaced each class of a screen as the class did', async () => {
    const built = await rendered(
      replaced.flatMap(([before, after]) => [before, after]).map((classes) => classes.split(' ')),
    )
    const differ = replaced.flatMap(([before, after], index) => {
      const [was = [], now = []] = built.slice(index * 2, index * 2 + 2)
      return now.length > 0 && now.join('\n') === was.join('\n')
        ? []
        : [`${after} builds\n  ${now.join('\n  ')}\nin place of ${before}\n  ${was.join('\n  ')}`]
    })
    expect(differ).toEqual([])
  })

  // The index card and its tab set their own edge at night, as a dark variant would: the chosen
  // state, as weighty, wins by coming after them.
  it('draws a chosen card and its tab over the index card they are', async () => {
    const compiler = await compile(stylesheet, { base: src, onDependency: () => {} })
    const css = compiler.build(['index-tab', 'index-card', 'index-tab-chosen', 'index-card-chosen'])
    const at = (name: string) => css.indexOf(`.${name} {`)
    expect(at('index-tab')).toBeGreaterThan(-1)
    expect(at('index-card')).toBeGreaterThan(-1)
    expect(at('index-tab-chosen')).toBeGreaterThan(at('index-tab'))
    expect(at('index-card-chosen')).toBeGreaterThan(at('index-card'))
  })

  // The three applications wear one look: a token of the core changes in all three or in none
  // (docs/ARCHITECTURE.md, Frontends).
  it('shares the core of its tokens with the other applications', () => {
    const core = coreOf(stylesheet)
    expect(core).not.toEqual([])
    for (const app of ['admin', 'panel']) expect(coreOf(stylesheetOf(app)), app).toEqual(core)
  })
})
