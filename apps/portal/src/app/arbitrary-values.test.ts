// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// A screen sizes and places what it draws on the theme's scales: a size, a ratio or a breakpoint
// the scales lack becomes a token of packages/theme/src/theme.css, never a value of the screen's
// own (the `opos-ui` skill, "Style through the tokens").

const SRC = join(import.meta.dirname, '..')

const screens = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
  (file) =>
    /^(features|app)\//.test(file) && /\.tsx?$/.test(file) && !/\.(test|d)\.tsx?$/.test(file),
)

/**
 * A utility or a breakpoint given a number or a sum of its own: `max-w-[23.75rem]`,
 * `min-[420px]:`, `max-h-[calc(100dvh-2rem)]`.
 */
const OWN_VALUE = /(?<![\w-])([a-z]+(?:-[a-z]+)*)-\[((?:\d|(?:calc|min|max|clamp)\()[^\]]*)\]/g

/** The templates of a grid or a flex item lay out tracks, which no scale holds. */
const TEMPLATES = new Set(['grid-cols', 'grid-rows', 'flex'])

describe('the values of the screens', () => {
  it('finds the screens', () => {
    expect(screens.length).toBeGreaterThan(0)
  })

  it('takes every size, ratio and breakpoint from the scales', () => {
    const own = screens.flatMap((file) =>
      [...readFileSync(join(SRC, file), 'utf8').matchAll(OWN_VALUE)]
        .filter(([, utility]) => !TEMPLATES.has(utility!))
        .map(([value]) => `${value} (${file})`),
    )
    expect(own).toEqual([])
  })
})
