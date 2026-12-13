import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { HERO_ARTWORK, HeroArtwork } from './hero-artwork'

afterEach(cleanup)

// The designer's brief stands an artwork at each side of the home page's hero, fading into the
// paper towards its words. The artwork is the designer's, under a licence
// (docs/adr/0106-keep-generative-models-out-of-the-public-image-not-out-of-the-design-work.md).
describe('HeroArtwork', () => {
  it('stands an artwork at each side, hidden from a screen reader, faded towards the words', () => {
    const { container } = render(
      <HeroArtwork artwork={{ left: '/left.webp', right: '/right.webp' }} />,
    )

    const root = container.firstElementChild!
    expect(root.getAttribute('aria-hidden')).toBe('true')
    // Beside the column only where the window has room for it.
    expect(root.className).toMatch(/\bhidden\b.*\bxl:block\b/)
    const images = [...container.querySelectorAll('img')]
    expect(images.map((image) => image.getAttribute('src'))).toEqual(['/left.webp', '/right.webp'])
    expect(images.every((image) => image.getAttribute('alt') === '')).toBe(true)
    expect(container.querySelectorAll('[data-slot=artwork-fade]')).toHaveLength(2)
  })

  it('draws nothing of a side with no artwork', () => {
    const { container } = render(<HeroArtwork artwork={{ left: '/left.webp' }} />)
    expect(container.querySelectorAll('img')).toHaveLength(1)
    expect(container.querySelectorAll('[data-slot=artwork-fade]')).toHaveLength(1)
  })

  it('draws nothing of a hero with no artwork', () => {
    const { container } = render(<HeroArtwork artwork={{}} />)
    expect(container.firstElementChild).toBeNull()
  })

  it('stands the designer’s artwork from this feature’s assets at both sides of the hero', () => {
    expect(HERO_ARTWORK.left).toMatch(/assets\/hero-left\.webp$/)
    expect(HERO_ARTWORK.right).toMatch(/assets\/hero-right\.webp$/)
  })
})
