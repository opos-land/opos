// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// A screen sets its type through the steps of the theme's type scale (`text-title`,
// `text-body`, ...), never a size of its own nor Tailwind's steps
// (docs/adr/0172-keep-the-look-of-the-three-frontends-in-one-theme-package.md).

const SRC = join(import.meta.dirname, '..')

/** The screens: what `shared/ui` composes from shadcn/ui may keep a size the tokens cannot say. */
const screens = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
  (file) =>
    /^(features|app)\//.test(file) && /\.tsx?$/.test(file) && !/\.(test|d)\.tsx?$/.test(file),
)

/** A font size, a line height or a letter spacing written as a value: `text-[0.9375rem]`. */
const OWN_TYPE = /\b(text|leading|tracking)-\[\d[^\]]*\]/g

/** Tailwind's own steps of size, line height (`leading-tight`, `leading-5`) and letter spacing. */
const TAILWIND_TYPE =
  /(?<![\w-])(text-(xs|sm|base|lg|xl|[2-9]xl)|leading-(none|tight|snug|normal|relaxed|loose|\d+(?:\.\d+)?)|tracking-(tighter|tight|wide|wider|widest))(?![\w-])/g

const found = (pattern: RegExp, files: string[]) =>
  files.flatMap((file) =>
    [...readFileSync(join(SRC, file), 'utf8').matchAll(pattern)].map(
      ([value]) => `${value} (${file})`,
    ),
  )

describe('the type of the screens', () => {
  it('finds the screens', () => {
    expect(screens.length).toBeGreaterThan(0)
  })

  it('sets no size of its own as a value', () => {
    expect(found(OWN_TYPE, screens)).toEqual([])
  })

  it("takes no step of Tailwind's", () => {
    expect(found(TAILWIND_TYPE, screens)).toEqual([])
  })
})
