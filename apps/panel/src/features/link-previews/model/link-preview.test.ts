import { setupI18n } from '@lingui/core'
import { type LinkPreview } from '@opos/contract'
import { activateLocale } from '@opos/i18n'
import { describe, expect, it } from 'vitest'
import { cardPicture, cardText } from './link-preview'

const API = 'https://api.opos.example/'
const place = { apiUrl: API, tenantSlug: 'con-a', editionId: 'e1' }
const FILE = '11111111-1111-4111-8111-111111111111'

const preview = (changes: Partial<LinkPreview> = {}): LinkPreview => ({
  description: null,
  image: null,
  fallback: { description: null, image: null },
  ...changes,
})

const card = (fileId: string) =>
  `https://api.opos.example/public/tenants/con-a/link-preview-files/${fileId}/large`

// docs/specs/0024-link-previews.md, N2: the picture as the head shows it (L5, L6).
describe('cardPicture', () => {
  it("shows a page's own picture large: the convention's anyone reads, an edition's by its route", () => {
    const own = preview({ image: { fileId: FILE } })

    expect(cardPicture('convention', own, place)).toEqual({
      large: true,
      source: { at: 'url', url: card(FILE) },
    })
    expect(cardPicture('edition', own, place)).toEqual({
      large: true,
      source: { at: 'edition', editionId: 'e1', fileId: FILE },
    })
    expect(cardPicture('shop', own, place)).toEqual({
      large: true,
      source: { at: 'shop', editionId: 'e1', fileId: FILE },
    })
  })

  it("shows the edition's page's picture on the shop through the shop's route", () => {
    const fallback = { description: null, image: { fileId: FILE, from: 'edition' as const } }

    expect(cardPicture('shop', preview({ fallback }), place)).toEqual({
      large: true,
      source: { at: 'shop', editionId: 'e1', fileId: FILE },
    })
  })

  it("shows the convention's picture large and the logo small, as a JPEG", () => {
    const from = (source: 'convention' | 'logo') =>
      preview({ fallback: { description: null, image: { fileId: FILE, from: source } } })

    expect(cardPicture('edition', from('convention'), place)).toEqual({
      large: true,
      source: { at: 'url', url: card(FILE) },
    })
    expect(cardPicture('convention', from('logo'), place)).toEqual({
      large: false,
      source: {
        at: 'url',
        url: `https://api.opos.example/public/tenants/con-a/logo-files/${FILE}/preview`,
      },
    })
  })

  it('shows none where neither the pages nor the logo give one', () => {
    expect(cardPicture('shop', preview(), place)).toBeNull()
  })
})

// docs/specs/0024-link-previews.md, N2: the title and the description as the head writes them
// (L2, L4), the description as it is typed.
describe('cardText', () => {
  const inPolish = async () => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')
    return i18n
  }
  const tenant = { name: 'Konwent A', timezone: 'Europe/Warsaw' }
  const edition = {
    name: 'Konwent A 2027',
    startsAt: '2027-03-11T23:30:00.000Z',
    endsAt: '2027-03-14T17:00:00.000Z',
    venueName: 'Hala',
    venueAddress: null,
    venueCity: 'Poznań',
  }
  const when = new Intl.DateTimeFormat('pl', {
    dateStyle: 'medium',
    timeZone: 'Europe/Warsaw',
  }).formatRange(new Date(edition.startsAt), new Date(edition.endsAt))

  it('says what is typed, trimmed, before what the page shows in its place', async () => {
    const i18n = await inPolish()
    const fallback = { description: 'Trzy dni gier', image: null }

    expect(
      cardText(i18n, 'shop', tenant, edition, '  Bilety już są ', preview({ fallback })),
    ).toEqual({
      title: 'Sklep · Konwent A 2027',
      description: 'Bilety już są',
    })
    expect(cardText(i18n, 'shop', tenant, edition, ' ', preview({ fallback })).description).toBe(
      'Trzy dni gier',
    )
  })

  it('says when and where an edition takes place where no page has a description', async () => {
    expect(cardText(await inPolish(), 'edition', tenant, edition, '', preview())).toEqual({
      title: 'Konwent A 2027',
      description: `${when} · Hala, Poznań`,
    })
  })

  it("names the convention and says what OPOS is on the convention's page", async () => {
    expect(cardText(await inPolish(), 'convention', tenant, undefined, '', preview())).toEqual({
      title: 'Konwent A',
      description:
        'Zobacz, co się zbliża, znajdź konwent w pobliżu i kup akredytację. Jedno konto na wszystkie konwenty.',
    })
  })
})
