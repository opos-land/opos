import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Logo } from './logo'

afterEach(cleanup)

/** The paths of the drawings the logo shows in a theme, as the classes of the `dark` variant hide them. */
function shown(theme: 'light' | 'dark') {
  return [...render(<Logo />).container.querySelectorAll('svg')]
    .filter((svg) => {
      const classes = svg.getAttribute('class')?.split(' ') ?? []
      if (theme === 'light') return !classes.includes('hidden')
      if (classes.includes('dark:hidden')) return false
      return !classes.includes('hidden') || classes.includes('dark:block')
    })
    .flatMap((svg) => [...svg.querySelectorAll('path')])
    .map((path) => path.getAttribute('d') ?? '')
}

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

  // Light on a dark ground, the solid opossum reads as a blot: the designer draws its body open.
  it('draws the designer’s white opossum in the dark theme and keeps its letters', () => {
    const [lightOpossum, lightLetters] = shown('light')
    const [darkOpossum, darkLetters] = shown('dark')

    expect(shown('light')).toHaveLength(2)
    expect(shown('dark')).toHaveLength(2)
    expect(darkOpossum).not.toEqual(lightOpossum)
    expect(darkOpossum!.split('M').length).toBeGreaterThan(lightOpossum!.split('M').length)
    expect(darkLetters).toEqual(lightLetters)
  })
})
