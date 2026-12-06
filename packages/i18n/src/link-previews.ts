import type { I18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'

// What the head of a convention's page, an edition's page and its shop says of them, in the
// convention's language (docs/specs/0024-link-previews.md, L2 and L4): the portal's server writes
// it into the head, and the panel shows it in the preview of a shared link.

// The messages carry a context of their own, so that no application's catalog holds the same
// identifier: the head and the panel's preview read the same words from this catalog alone.

/** What OPOS is, said by a page that says nothing of itself. */
export const portalBlurb = msg({
  message:
    'See what is coming, find a convention near you and buy a ticket. One account for every convention.',
  context: 'the head of a page',
})

const shop = msg({ message: 'Shop', context: 'the head of a page' })

/** What a head reads of a convention. */
export interface LinkPreviewConvention {
  name: string
  timezone: string
}

/** What a head reads of an edition. */
export interface LinkPreviewEdition {
  name: string
  startsAt: string
  endsAt: string
  venueName: string | null
  venueAddress: string | null
  venueCity: string | null
}

/** A page whose head names a convention, an edition or its shop. */
export type LinkPreviewSubject =
  | { page: 'convention'; convention: LinkPreviewConvention }
  | { page: 'edition' | 'shop'; convention: LinkPreviewConvention; edition: LinkPreviewEdition }

/** The parts of a line that are there, one ` · ` between each, as a title joins them. */
const joined = (parts: readonly string[]) => parts.filter((part) => part.trim()).join(' · ')

/** When an edition takes place, in the convention's time zone, and where, when it has a venue. */
function whenAndWhere(i18n: I18n, timeZone: string, edition: LinkPreviewEdition) {
  const when = new Intl.DateTimeFormat(i18n.locale, {
    dateStyle: 'medium',
    timeZone,
  }).formatRange(new Date(edition.startsAt), new Date(edition.endsAt))
  const venue = [edition.venueName, edition.venueAddress, edition.venueCity].filter(
    (part) => part !== null,
  )
  return joined([when, venue.join(', ')])
}

/**
 * What names a page, most specific first, and what it says of itself, in the language of `i18n`:
 * a convention by its name, saying what OPOS is; an edition by its name, saying when and where it
 * takes place; its shop as "Shop" with the edition's name, which a preview that said "Shop" alone
 * would leave unsaid.
 */
export function linkPreviewText(i18n: I18n, subject: LinkPreviewSubject) {
  if (subject.page === 'convention') {
    return { parts: [subject.convention.name], description: i18n._(portalBlurb) }
  }
  const { convention, edition } = subject
  return {
    parts: subject.page === 'shop' ? [i18n._(shop), edition.name] : [edition.name],
    description: whenAndWhere(i18n, convention.timezone, edition),
  }
}
