// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { compile } from '@tailwindcss/node'
import { cn } from 'cn'
import { describe, expect, it } from 'vitest'

const src = import.meta.dirname
const stylesheet = readFileSync(join(src, 'styles.css'), 'utf8')
const theme = readFileSync(createRequire(import.meta.url).resolve('@opos/theme/theme.css'), 'utf8')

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
  /^-?(bg|text|border(-[xytrblse])?|outline|ring|ring-offset|divide|fill|stroke|decoration|caret|shadow|from|via|to|rounded(-[a-z]{1,2})?)-[a-z]/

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

describe('styles.css', () => {
  // A page as short as the window and a longer one keep the same width: nothing moves between them.
  it("always shows the page's scrollbar, in the colors of the theme", async () => {
    const compiler = await compile(stylesheet, { base: src, onDependency: () => {} })
    const css = compiler.build([])
    // Every rule of the selector: the theme's and the application's own.
    const rule = (selector: string) =>
      [...css.matchAll(new RegExp(`(^|\\n)\\s*${selector.replace('.', '\\.')} \\{[^}]*`, 'g'))]
        .map(([match]) => match)
        .join('\n')

    expect(rule('html')).toMatch(/overflow-y: scroll;/)
    expect(rule('html')).toMatch(/scrollbar-color: var\(--input\) var\(--background\);/)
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

  // tsconfig.json resolves `cn` to the theme's, which merges a step of the type scale as a size.
  it("merges the theme's type scale as sizes, beside the color of the text", () => {
    expect(cn('text-sm text-primary-foreground', 'text-label')).toBe(
      'text-primary-foreground text-label',
    )
  })

  // The mustard is a fill, never text: dark enough to be read is `text-mark`
  // (packages/theme/src/theme.css).
  it('reads no text in the mustard', () => {
    const read = (path: string) => readFileSync(join(src, path), 'utf8')
    const mustard = sources.filter((path) => /\btext-highlight(?!-)/.test(read(path)))
    expect(mustard).toEqual([])
  })

  // The look is the theme's (docs/adr/0172-keep-the-look-of-the-three-frontends-in-one-theme-package.md):
  // a token set here would escape the theme's own checks, such as its contrast.
  it('sets no token of the look of its own', () => {
    expect(stylesheet).not.toMatch(/^((:root|\.dark)\s*\{|@theme\b)/m)
  })

  // A variable no stylesheet declares makes its declaration invalid, with nothing to say so.
  it('reads only variables the theme or the stylesheet itself declares', () => {
    const declared = new Set(
      [...`${theme}\n${stylesheet}`.matchAll(/(--[\w-]+)\s*:/g)].map(([, name]) => name),
    )
    const read = [...stylesheet.matchAll(/var\((--[\w-]+)/g)].map(([, name]) => name)
    expect(read.filter((name) => !declared.has(name))).toEqual([])
  })

  // No text under 14 px, which many readers cannot read whatever its contrast: neither a size the
  // stylesheet sets nor one a class writes (docs/ARCHITECTURE.md, Frontends).
  it('sets no text under 14 px', () => {
    const px = (value: string, unit: string) => Number(value) * (unit === 'px' ? 1 : 16)
    const sheet = [...stylesheet.matchAll(/font-size:\s*([\d.]+)(rem|px)/g)]
      .filter(([, value = '', unit = '']) => px(value, unit) < 14)
      .map(([size]) => size)
    expect(sheet).toEqual([])
    const classes = sources.flatMap((path) =>
      [...readFileSync(join(src, path), 'utf8').matchAll(/text-\[([\d.]+)(rem|px)\]/g)]
        .filter(([, value = '', unit = '']) => px(value, unit) < 14)
        .map(([name]) => `${path}: ${name}`),
    )
    expect(classes).toEqual([])
  })
})
