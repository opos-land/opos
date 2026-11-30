import { type PublicPartnerSection } from '@opos/contract'
import { describe, expect, it } from 'vitest'
import { bySize, LOGO_PLACE, partnerLogoUrl } from './partners'

type Shown = PublicPartnerSection['partners'][number]

const partner = (id: string, size: Shown['size']): Shown => ({
  id,
  name: id,
  size,
  url: null,
  description: null,
  logo: null,
})

describe('the partners of a section', () => {
  it('stand by size, the large ones first, each size in the order it came', () => {
    const groups = bySize([
      partner('small-a', 'small'),
      partner('large-a', 'large'),
      partner('small-b', 'small'),
      partner('large-b', 'large'),
    ])

    expect(groups.map(({ size, partners }) => [size, partners.map((p) => p.id)])).toEqual([
      ['large', ['large-a', 'large-b']],
      ['small', ['small-a', 'small-b']],
    ])
  })

  it('leave out a size none of them has', () => {
    expect(bySize([])).toEqual([])
    expect(bySize([partner('medium', 'medium')]).map(({ size }) => size)).toEqual(['medium'])
  })
})

describe("a partner's logo", () => {
  it('is served by the API in the size of its partner, without sign-in', () => {
    expect(partnerLogoUrl('https://api.example/', 'convention-a', 'file-1', 'medium')).toBe(
      'https://api.example/public/tenants/convention-a/partner-files/file-1/medium',
    )
  })
})

describe('the place of a logo', () => {
  // The variants the API makes (docs/specs/0018-edition-partners.md, Files).
  const variant = {
    large: { width: 640, height: 480 },
    medium: { width: 400, height: 300 },
    small: { width: 280, height: 210 },
  }

  it('grows with the size of the partner, four wide by three high', () => {
    expect(LOGO_PLACE).toEqual({
      large: { width: 295, height: 221 },
      medium: { width: 180, height: 135 },
      small: { width: 121, height: 91 },
    })
  })

  it('is drawn from a variant at least twice its size, so a logo stays sharp', () => {
    for (const size of ['large', 'medium', 'small'] as const) {
      expect(LOGO_PLACE[size].width * 2, size).toBeLessThanOrEqual(variant[size].width)
      expect(LOGO_PLACE[size].height * 2, size).toBeLessThanOrEqual(variant[size].height)
    }
  })
})
