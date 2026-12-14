import { readFileSync } from 'node:fs'
import { join } from 'node:path'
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
// credit, which the portal's document carries in its head
// (docs/adr/0106-keep-generative-models-out-of-the-public-image-not-out-of-the-design-work.md, NOTICE.md).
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

  it('fills the hero’s whole height, however tall its text makes it, leaving no hard edge below', () => {
    const { container } = renderWithProviders(<HeroArtwork artwork={{ left, right }} />)

    const layers = [...container.querySelectorAll('img, [data-slot=artwork-fade]')]
    expect(layers).toHaveLength(4)
    for (const layer of layers) expect(layer.className.split(' ')).toContain('h-full')
  })

  it('keeps each picture at least as tall as the brief draws it, so a shorter hero crops it', () => {
    const { container } = renderWithProviders(<HeroArtwork artwork={{ left, right }} />)

    const [leftImage, rightImage] = [...container.querySelectorAll('img')]
    expect(leftImage!.className.split(' ')).toContain('min-h-76.75')
    expect(rightImage!.className.split(' ')).toContain('min-h-77')
  })

  it('shows no credit on the page: the document’s head carries it', () => {
    const { container } = renderWithProviders(<HeroArtwork artwork={{ left, right }} />)
    expect(screen.queryByRole('link')).toBeNull()
    expect(container.textContent).toBe('')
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

  it('credits each author of the artwork in the head of the portal’s document', () => {
    const html = readFileSync(join(import.meta.dirname, '../../../../index.html'), 'utf8')
    const head = html.slice(0, html.indexOf('</head>'))
    const credit = /<meta\s+name="credits"\s+content="([^"]*)"/.exec(head)?.[1]
    for (const author of new Set([HERO_ARTWORK.left?.author, HERO_ARTWORK.right?.author])) {
      // In the words its licence asks for, with the address it links to.
      expect(credit).toContain(`designed by ${author} - Magnific.com`)
    }
    expect(credit).toContain('https://www.magnific.com')
  })
})
