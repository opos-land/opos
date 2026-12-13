// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// A screen draws its icons from `shared/ui/icons`: Material Symbols, the set of the designer's
// brief. What `shared/ui` composes from shadcn/ui keeps the set the shadcn/ui CLI writes.

const SRC = join(import.meta.dirname, '..')

/**
 * Files copied between the portal, the panel and the admin application (the `opos-ui` skill),
 * which change together: their icons are controls, as shadcn/ui's.
 */
const COPIED = ['theme-toggle.tsx', 'language-switcher.tsx']

const screens = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
  (file) =>
    /^(features|app)\//.test(file) &&
    /\.tsx?$/.test(file) &&
    !/\.(test|d)\.tsx?$/.test(file) &&
    !COPIED.some((name) => file.endsWith(`/${name}`)),
)

describe('the icons of the screens', () => {
  it('finds the screens', () => {
    expect(screens.length).toBeGreaterThan(0)
  })

  it('come from the icons of shared/ui, never from Lucide', () => {
    const lucide = screens.filter((file) =>
      /from 'lucide-react'/.test(readFileSync(join(SRC, file), 'utf8')),
    )
    expect(lucide).toEqual([])
  })
})
