import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Logo } from './logo'

afterEach(cleanup)

/** The drawings the logo shows in a theme, as the classes of the `dark` variant hide them. */
function shown(theme: 'light' | 'dark') {
  return [...render(<Logo />).container.querySelectorAll('path')]
    .filter((path) => {
      const classes = path.getAttribute('class')?.split(' ') ?? []
      if (theme === 'light') return !classes.includes('hidden')
      if (classes.includes('dark:hidden')) return false
      return !classes.includes('hidden') || classes.includes('dark:inline')
    })
    .map((path) => path.getAttribute('d') ?? '')
}

describe('Logo', () => {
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
