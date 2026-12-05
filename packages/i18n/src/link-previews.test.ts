import { setupI18n } from '@lingui/core'
import { describe, expect, it } from 'vitest'
import { activateLocale } from './catalog'
import { linkPreviewText } from './link-previews'

async function inLocale(locale: 'en' | 'pl') {
  const i18n = setupI18n()
  await activateLocale(i18n, locale)
  return i18n
}

const convention = { name: 'Konwent A', timezone: 'Europe/Warsaw' }

// It starts half an hour after midnight in Warsaw, which is still the day before in UTC.
const edition = {
  name: 'Konwent A 2027',
  startsAt: '2027-03-11T23:30:00.000Z',
  endsAt: '2027-03-14T17:00:00.000Z',
  venueName: 'Hala Targowa',
  venueAddress: 'Ulica 1',
  venueCity: 'Poznań',
}

const dates = (locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'Europe/Warsaw' }).formatRange(
    new Date(edition.startsAt),
    new Date(edition.endsAt),
  )

// What the head of a convention's pages says of them (docs/specs/0024-link-previews.md, L2, L4).
describe('linkPreviewText', () => {
  it('names a convention by its name, saying what OPOS is', async () => {
    expect(linkPreviewText(await inLocale('en'), { page: 'convention', convention })).toEqual({
      parts: ['Konwent A'],
      description:
        'See what is coming, find a convention near you and buy a ticket. One account for every convention.',
    })
    expect(
      linkPreviewText(await inLocale('pl'), { page: 'convention', convention }).description,
    ).toBe(
      'Zobacz, co się zbliża, znajdź konwent w pobliżu i kup akredytację. Jedno konto na wszystkie konwenty.',
    )
  })

  it("says when and where an edition takes place, in the convention's time zone", async () => {
    const text = linkPreviewText(await inLocale('pl'), { page: 'edition', convention, edition })

    expect(text).toEqual({
      parts: ['Konwent A 2027'],
      description: `${dates('pl')} · Hala Targowa, Ulica 1, Poznań`,
    })
    expect(text.description).toContain('12')
    expect(text.description).not.toContain('11')
  })

  it('says only when for an edition with no venue', async () => {
    const away = { ...edition, venueName: null, venueAddress: null, venueCity: null }

    expect(
      linkPreviewText(await inLocale('en'), { page: 'edition', convention, edition: away }),
    ).toEqual({ parts: ['Konwent A 2027'], description: dates('en') })
  })

  it("names the shop with its edition, in the convention's language", async () => {
    expect(linkPreviewText(await inLocale('en'), { page: 'shop', convention, edition })).toEqual({
      parts: ['Shop', 'Konwent A 2027'],
      description: `${dates('en')} · Hala Targowa, Ulica 1, Poznań`,
    })
    expect(
      linkPreviewText(await inLocale('pl'), { page: 'shop', convention, edition }).parts,
    ).toEqual(['Sklep', 'Konwent A 2027'])
  })
})
