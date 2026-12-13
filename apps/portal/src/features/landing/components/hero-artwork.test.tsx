import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { HERO_ARTWORK, HeroArtwork } from './hero-artwork'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const left = { src: '/left.webp', author: 'liuzishan' }
const right = { src: '/right.webp', author: 'upklyak' }

// The designer's brief stands an artwork at each side of the home page's hero, fading into the
// paper towards its words. The artwork is licensed stock whose free licence asks for its author's
// credit beside it (docs/adr/0106-keep-generative-models-out-of-the-public-image-not-out-of-the-design-work.md, NOTICE.md).
describe('HeroArtwork', () => {
  it('stands an artwork at each side, hidden from a screen reader, faded towards the words', () => {
    const { container } = renderWithProviders(<HeroArtwork artwork={{ left, right }} />)

    const art = container.querySelector('[aria-hidden=true]')!
    // Beside the column only where the window has room for it.
    expect(art.className).toMatch(/\bhidden\b.*\bxl:block\b/)
    // As tall as the hero and no taller: a hero of a heading alone, as an account sees it, does
    // not lay the artwork over what follows it.
    expect(art.className.split(' ')).toContain('inset-0')
    expect(art.className).not.toMatch(/\bh-\d/)
    const images = [...art.querySelectorAll('img')]
    expect(images.map((image) => image.getAttribute('src'))).toEqual(['/left.webp', '/right.webp'])
    expect(images.every((image) => image.getAttribute('alt') === '')).toBe(true)
    // A narrow window, which shows none of it, does not download it either.
    expect(images.every((image) => image.getAttribute('loading') === 'lazy')).toBe(true)
    expect(art.querySelectorAll('[data-slot=artwork-fade]')).toHaveLength(2)
  })

  it('credits each artwork beside it, in the words its licence asks for, linked to Magnific', () => {
    renderWithProviders(<HeroArtwork artwork={{ left, right }} />)

    const credits = [...document.querySelectorAll('[data-slot=artwork-credit]')]
    expect(credits.map((credit) => credit.getAttribute('data-side'))).toEqual(['left', 'right'])
    expect(credits.map((credit) => credit.textContent)).toEqual([
      'designed by liuzishan - Magnific.com',
      'designed by upklyak - Magnific.com',
    ])
    const links = screen.getAllByRole('link')
    expect(links.every((link) => link.getAttribute('href') === 'https://www.magnific.com')).toBe(
      true,
    )
    // Each at its artwork's corner, and shown with the artwork alone.
    expect(credits[0]!.className).toMatch(/\bleft-3\b/)
    expect(credits[1]!.className).toMatch(/\bright-3\b/)
    expect(credits.every((credit) => credit.className.split(' ').includes('bottom-1'))).toBe(true)
    expect(credits.every((credit) => /\bhidden\b.*\bxl:block\b/.test(credit.className))).toBe(true)
  })

  it('credits an author beside each of their artworks', () => {
    renderWithProviders(
      <HeroArtwork artwork={{ left, right: { ...right, author: 'liuzishan' } }} />,
    )
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })

  it('credits only the side that has an artwork', () => {
    renderWithProviders(<HeroArtwork artwork={{ right }} />)
    expect(
      [...document.querySelectorAll('[data-slot=artwork-credit]')].map((credit) =>
        credit.getAttribute('data-side'),
      ),
    ).toEqual(['right'])
  })

  it('draws nothing of a side with no artwork', () => {
    const { container } = renderWithProviders(<HeroArtwork artwork={{ left }} />)
    expect(container.querySelectorAll('img')).toHaveLength(1)
    expect(container.querySelectorAll('[data-slot=artwork-fade]')).toHaveLength(1)
  })

  it('draws nothing of a hero with no artwork', () => {
    const { container } = renderWithProviders(<HeroArtwork artwork={{}} />)
    expect(container.firstElementChild).toBeNull()
  })

  it('stands the artwork of this feature’s assets at both sides of the hero', () => {
    expect(HERO_ARTWORK.left?.src).toMatch(/assets\/hero-left\.webp$/)
    expect(HERO_ARTWORK.right?.src).toMatch(/assets\/hero-right\.webp$/)
    // Both are liuzishan's.
    expect([HERO_ARTWORK.left?.author, HERO_ARTWORK.right?.author]).toEqual([
      'liuzishan',
      'liuzishan',
    ])
  })
})
