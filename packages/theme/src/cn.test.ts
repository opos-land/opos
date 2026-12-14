import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { cn, typeScale } from './cn'

const stylesheet = readFileSync(join(import.meta.dirname, 'theme.css'), 'utf8')

describe('cn', () => {
  // A step of the type scale that cn does not know is taken for a color: it would drop the color of
  // the text it sits beside, or be dropped by it.
  it('knows every step of the type scale the theme names', () => {
    // Tailwind's own steps, which the theme may hold at another size, tailwind-merge already knows.
    const tailwind = new Set(['xs', 'sm', 'base', 'lg', 'xl'])
    const steps = [...stylesheet.matchAll(/^\s*--text-([a-z]+):/gm)]
      .map(([, name]) => name)
      .filter((name) => !tailwind.has(name!))
    expect(new Set(typeScale)).toEqual(new Set(steps))
    expect(cn('text-xs text-muted-foreground', 'text-caption')).toBe(
      'text-muted-foreground text-caption',
    )
  })

  it('merges a step of the type scale as a size, beside the color of the text', () => {
    expect(cn('text-[0.9375rem] text-primary-foreground', 'text-label')).toBe(
      'text-primary-foreground text-label',
    )
    expect(cn('text-label', 'text-highlight-foreground')).toBe(
      'text-label text-highlight-foreground',
    )
    expect(cn('text-sm', 'text-body', 'text-caption')).toBe('text-caption')
  })
})
