import { cleanup, render } from '@testing-library/react'
import { type ReactElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { Logo, LogoMark } from './logo'

afterEach(cleanup)

type Theme = 'light' | 'dark'

/** The paths of the drawings a component shows in a theme, as the classes of the `dark` variant hide them. */
function shown(drawing: ReactElement, theme: Theme) {
  return [...render(drawing).container.querySelectorAll('svg')]
    .filter((svg) => {
      const classes = svg.getAttribute('class')?.split(' ') ?? []
      if (theme === 'light') return !classes.includes('hidden')
      if (classes.includes('dark:hidden')) return false
      return !classes.includes('hidden') || classes.includes('dark:block')
    })
    .flatMap((svg) => [...svg.querySelectorAll('path')])
}

/** The outlines of the paths a drawing shows in a theme, each as the points it names, in order. */
function outlines(drawing: ReactElement, theme: Theme) {
  return shown(drawing, theme).flatMap((path) =>
    (path.getAttribute('d') ?? '')
      .split('M')
      .filter(Boolean)
      .map((outline) => {
        const numbers = (outline.match(/-?\d*\.?\d+/g) ?? []).map(Number)
        return numbers.flatMap((value, i) =>
          i % 2 ? [] : [[value, numbers[i + 1] ?? NaN] as const],
        )
      }),
  )
}

describe('LogoMark', () => {
  // Whatever holds the logo sizes it and hides it from assistive technology, in either theme.
  it('gives both of its drawings the class and the props it is given', () => {
    const drawings = [
      ...render(<LogoMark className="size-8" data-x="1" />).container.querySelectorAll('svg'),
    ]

    expect(drawings).toHaveLength(2)
    for (const drawing of drawings) {
      expect([...drawing.classList]).toContain('size-8')
      expect(drawing.getAttribute('data-x')).toBe('1')
      expect(drawing.getAttribute('aria-hidden')).toBe('true')
      expect(drawing.getAttribute('overflow')).toBe('visible')
      expect(drawing.getAttribute('fill')).toBe('currentColor')
    }
    expect([...drawings[0]!.classList]).toContain('dark:hidden')
    expect([...drawings[1]!.classList]).toEqual(expect.arrayContaining(['hidden', 'dark:block']))
  })

  // Two drawings of the opossum would show two different animals beside each other.
  it.each<Theme>(['light', 'dark'])(
    'is the logo’s opossum alone, drawn as the logo draws it and at its scale, in the %s theme',
    (theme) => {
      const mark = outlines(<LogoMark />, theme)
      // The logo draws its opossum first, as the designer's file does.
      const opossum = outlines(<Logo />, theme).slice(0, mark.length)

      expect(opossum.map((outline) => outline.length)).toEqual(
        mark.map((outline) => outline.length),
      )
      // Each point of the mark stands where the logo's stands, moved by one offset.
      const [mx, my] = mark[0]![0]!
      const [ox, oy] = opossum[0]![0]!
      mark.forEach((outline, i) =>
        outline.forEach(([x, y], j) => {
          const [lx, ly] = opossum[i]![j]!
          expect(lx - x).toBeCloseTo(ox - mx, 0)
          expect(ly - y).toBeCloseTo(oy - my, 0)
        }),
      )
    },
  )

  // Light on a dark ground, the solid opossum reads as a blot: the designer draws its body open.
  it('is the designer’s white version in the dark theme, its body open', () => {
    const light = outlines(<LogoMark />, 'light')
    const dark = outlines(<LogoMark />, 'dark')

    expect(shown(<LogoMark />, 'light')).toHaveLength(1)
    expect(shown(<LogoMark />, 'dark')).toHaveLength(1)
    expect(dark).not.toEqual(light)
    expect(dark.length).toBeGreaterThan(light.length)
  })
})

describe('Logo', () => {
  // Whatever holds the logo sizes it and hides it from assistive technology, in either theme.
  it('gives both of its drawings the class and the props it is given', () => {
    const drawings = [
      ...render(<Logo className="size-8" data-x="1" />).container.querySelectorAll('svg'),
    ]

    expect(drawings).toHaveLength(2)
    for (const drawing of drawings) {
      expect([...drawing.classList]).toContain('size-8')
      expect(drawing.getAttribute('data-x')).toBe('1')
      expect(drawing.getAttribute('aria-hidden')).toBe('true')
      expect(drawing.getAttribute('overflow')).toBe('visible')
      expect(drawing.getAttribute('fill')).toBe('currentColor')
    }
    expect([...drawings[0]!.classList]).toContain('dark:hidden')
    expect([...drawings[1]!.classList]).toEqual(expect.arrayContaining(['hidden', 'dark:block']))
  })

  it('keeps its letters in the dark theme and changes only its opossum', () => {
    const mark = { light: outlines(<LogoMark />, 'light'), dark: outlines(<LogoMark />, 'dark') }
    const letters = (theme: Theme) => outlines(<Logo />, theme).slice(mark[theme].length)

    expect(letters('dark')).toEqual(letters('light'))
    expect(letters('light')).not.toHaveLength(0)
  })
})
