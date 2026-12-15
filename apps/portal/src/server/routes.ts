import { type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import {
  editionSlug as editionSlugFormat,
  LINK_PREVIEW_IMAGE,
  type PublicEditionPage,
  type PublicTenant,
  shownLinkPreview,
  tenantSlug as tenantSlugFormat,
} from '@opos/contract'
import { DEFAULT_LOCALE, isLocale, type Locale } from '@opos/i18n'
import { linkPreviewText, portalBlurb } from '@opos/i18n/link-previews'
import { publicName } from '@opos/i18n/names'
import { joinTitle } from '../shared/lib/title'
import { excerpt, type HeadImage, type PageHead } from './html'
import { type Translators } from './i18n'
import { type PublicReads } from './reads'

// What the head of each page of the portal says (docs/ARCHITECTURE.md, Frontends). A page names
// itself here as it does in the tab, with the messages the page itself uses: a route added to the
// router is added here, and routes.router.test.ts fails until it is. A page that shows a stranger
// nothing is added as `unlisted`.

/** What a head is made from: the API's public answers, the messages and the API's own address. */
export interface HeadContext {
  reads: PublicReads
  translators: Translators
  /** The address a browser reaches the API at, which the pictures of a head are served from. */
  apiUrl: string
}

/** The parts of an address that vary, by the names its route gives them. */
type ParamsOf<Path extends string> = Path extends `${string}:${infer Name}/${infer Rest}`
  ? Record<Name, string> & ParamsOf<`/${Rest}`>
  : Path extends `${string}:${infer Name}`
    ? Record<Name, string>
    : Record<never, string>

type Head<Params> = (
  params: Params,
  context: HeadContext,
  path: string,
) => PageHead | Promise<PageHead>

interface Route {
  path: string
  segments: readonly string[]
  head: Head<Record<string, string>>
}

const segmentsOf = (path: string) => {
  const trimmed = path.replace(/\/+$/, '')
  return trimmed === '' ? [] : trimmed.slice(1).split('/')
}

const route = <Path extends string>(path: Path, head: Head<ParamsOf<Path>>): Route => ({
  path,
  segments: segmentsOf(path),
  head: head as Route['head'],
})

const application = msg`OPOS`
/** What the page for organizers says of itself, as its lead does. */
const forOrganizers = msg`OPOS is free for conventions: your team runs its editions and ticket sales in one panel, and your attendees find them in the portal, on a phone too.`

/**
 * The head every page starts from, and the head of any page while the API is out of reach: the
 * portal's name and what the portal is, at the page's own address.
 */
export function plainHead(
  translators: Translators,
  path: string,
  locale: Locale = DEFAULT_LOCALE,
): PageHead {
  const i18n = translators[locale]
  return {
    status: 200,
    locale,
    application: i18n._(application),
    parts: [],
    description: i18n._(portalBlurb),
    path,
    image: null,
    noIndex: false,
  }
}

/**
 * The head of a page that is not there: an address of no route, and whatever the API does not
 * find. It names no address, and a withdrawn, a taken-down and an unknown profile get it alike.
 */
function notThere(translators: Translators): PageHead {
  const head = plainHead(translators, '')
  return {
    ...head,
    status: 404,
    parts: [translators[head.locale]._(msg`Page not found`)],
    path: null,
    noIndex: true,
  }
}

/** A page named as it names itself in the tab, which says of itself what the portal is. */
const titled =
  (title: MessageDescriptor, noIndex = false): Head<Record<never, string>> =>
  (_params, { translators }, path) => {
    const head = plainHead(translators, path)
    return { ...head, parts: [translators[head.locale]._(title)], noIndex }
  }

/**
 * A page that shows a stranger nothing: what an account keeps for itself, a step a link or a code
 * opens, a checkout, an order. It is named as any other, and search engines are asked to leave it
 * out (docs/PRODUCT.md, 6). It is named in the default language with no read of the API, under a
 * convention's address too: only the one who opens it reads its name, in a language the server
 * does not know.
 */
const unlisted = (title: MessageDescriptor) => titled(title, true)

const apiPath = (apiUrl: string, ...parts: string[]) =>
  [apiUrl.replace(/\/+$/, ''), ...parts.map(encodeURIComponent)].join('/')

/** The language of a convention's pages: its own, where the portal has it. */
const languageOf = (tenant: PublicTenant) =>
  isLocale(tenant.defaultLocale) ? tenant.defaultLocale : DEFAULT_LOCALE

/**
 * The head of a convention's page, an edition's page or its shop, as the preview of its link reads
 * it (docs/specs/0024-link-previews.md): in the convention's language, named as the page names
 * itself, with the description and the picture the page or another has of its own, else what the
 * page says of itself and the convention's logo, small, as a JPEG.
 */
function linkPreviewHead(
  context: HeadContext,
  path: string,
  slug: string,
  tenant: PublicTenant,
  page: 'convention' | 'edition' | 'shop',
  edition?: PublicEditionPage,
): PageHead {
  const head = plainHead(context.translators, path, languageOf(tenant))
  const i18n = context.translators[head.locale]
  const text = edition
    ? linkPreviewText(i18n, {
        page: page === 'shop' ? 'shop' : 'edition',
        convention: tenant,
        edition,
      })
    : linkPreviewText(i18n, { page: 'convention', convention: tenant })
  const shown = shownLinkPreview(page, {
    convention: tenant.linkPreview,
    edition: edition?.linkPreview,
    shop: edition?.shopLinkPreview,
  })
  const files = (kind: string, fileId: string, variant: string) =>
    apiPath(context.apiUrl, 'public', 'tenants', slug, kind, fileId, variant)
  let image: HeadImage | null = null
  if (shown.image) {
    image = {
      url: files('link-preview-files', shown.image.image.fileId, 'large'),
      alt: joinTitle(text.parts),
      type: 'image/jpeg',
      ...LINK_PREVIEW_IMAGE,
      large: true,
    }
  } else if (tenant.logo) {
    image = {
      url: files('logo-files', tenant.logo.fileId, 'preview'),
      alt: tenant.name,
      type: 'image/jpeg',
    }
  }
  return { ...head, parts: text.parts, description: shown.description ?? text.description, image }
}

/**
 * Whether the parts of an address can be a convention's slug and its edition's. A convention's
 * pages are at the root, so any other address of one or two parts reaches them, such as
 * `/robots.txt`: one no slug can be is not there, with no read of the API and no place in the cache
 * of reads.
 */
const slugs = (tenantSlug: string, editionSlug?: string) =>
  tenantSlugFormat.safeParse(tenantSlug).success &&
  (editionSlug === undefined || editionSlugFormat.safeParse(editionSlug).success)

/** A page of an edition or its shop: named and described as the preview of its link is. */
const editionPage =
  (page: 'edition' | 'shop'): Head<{ tenantSlug: string; editionSlug: string }> =>
  async ({ tenantSlug, editionSlug }, context, path) => {
    if (!slugs(tenantSlug, editionSlug)) return notThere(context.translators)
    const [tenant, edition] = await Promise.all([
      context.reads.convention(tenantSlug),
      context.reads.edition(tenantSlug, editionSlug),
    ])
    if (!tenant || !edition) return notThere(context.translators)
    return linkPreviewHead(context, path, tenantSlug, tenant, page, edition)
  }

const ROUTES: readonly Route[] = [
  route('/', titled(msg`Fantasy conventions, in one place`)),
  route('/privacy', titled(msg`Privacy policy`)),
  route('/terms', titled(msg`Terms`)),
  route('/for-organizers', (_params, { translators }, path) => {
    const head = plainHead(translators, path)
    const i18n = translators[head.locale]
    return {
      ...head,
      parts: [i18n._(msg`Running a convention?`)],
      description: i18n._(forOrganizers),
    }
  }),
  route('/register', titled(msg`Create an account`)),
  route('/login', titled(msg`Sign in`)),
  route('/auth/confirm', unlisted(msg`Confirmation link`)),
  route('/auth/mfa', unlisted(msg`Two-factor authentication`)),
  route('/forgot-password', titled(msg`Reset your password`)),
  route('/account', unlisted(msg`Your account`)),
  route('/account/profile', unlisted(msg`Your profile`)),
  route('/account/orders', unlisted(msg`My orders`)),
  route('/account/orders/:tenantSlug/:orderId', unlisted(msg`Your order`)),
  // A published profile, by its public name; search engines are asked to leave it out, as the
  // page itself asks them (docs/specs/0016-public-profile.md, P10).
  route('/profiles/:profileId', async ({ profileId }, context, path) => {
    const profile = await context.reads.profile(profileId)
    if (!profile) return notThere(context.translators)
    const head = plainHead(context.translators, path)
    const i18n = context.translators[head.locale]
    const name = publicName(i18n, profile)
    return {
      ...head,
      parts: [name],
      description: profile.description ? excerpt(profile.description) : head.description,
      image: profile.avatar && {
        url: apiPath(context.apiUrl, 'public', 'avatar-files', profile.avatar.fileId, 'large'),
        alt: i18n._(msg`Avatar of ${name}`),
      },
      noIndex: true,
    }
  }),
  // The page names the profile it reports, which takes a read of the API: the head leaves the
  // name out, and is kept out of search engines as the profile is
  route('/profiles/:profileId/report', (_params, { translators }, path) => ({
    ...plainHead(translators, path),
    noIndex: true,
  })),
  route('/:tenantSlug', async ({ tenantSlug }, context, path) => {
    if (!slugs(tenantSlug)) return notThere(context.translators)
    const tenant = await context.reads.convention(tenantSlug)
    if (!tenant) return notThere(context.translators)
    return linkPreviewHead(context, path, tenantSlug, tenant, 'convention')
  }),
  route('/:tenantSlug/:editionSlug', editionPage('edition')),
  // The shop is named with its edition here, which its page's tab is not: a preview that said
  // "Shop" alone would say nothing of whose shop it is
  route('/:tenantSlug/:editionSlug/shop', editionPage('shop')),
  route('/:tenantSlug/:editionSlug/shop/checkout', unlisted(msg`Checkout`)),
  route('/:tenantSlug/:editionSlug/shop/result/:orderId', unlisted(msg`Your order`)),
  route('/order', unlisted(msg`Your order`)),
  // A shop's verification link: a title that names nothing of the edition, which only its holder
  // reads (docs/specs/0031-shop-verification-link.md, U4).
  route('/verify', unlisted(msg`Shop verification`)),
  route('/verify/shop', unlisted(msg`Shop verification`)),
  route('/verify/checkout', unlisted(msg`Shop verification`)),
]

/** The addresses the server knows, as the portal's router writes them. */
export const ROUTE_PATHS: readonly string[] = ROUTES.map(({ path }) => path)

function decoded(part: string) {
  try {
    return decodeURIComponent(part)
  } catch {
    return ''
  }
}

function paramsOf(pattern: readonly string[], parts: readonly string[]) {
  if (pattern.length !== parts.length) return null
  const params: Record<string, string> = {}
  for (const [index, segment] of pattern.entries()) {
    const part = parts[index]!
    if (!segment.startsWith(':')) {
      if (segment.toLowerCase() !== part.toLowerCase()) return null
      continue
    }
    const value = decoded(part)
    if (value === '') return null
    params[segment.slice(1)] = value
  }
  return params
}

/** How many parts of a route are fixed. */
const fixedParts = ({ segments }: Route) =>
  segments.filter((segment) => !segment.startsWith(':')).length

/**
 * The route of an address: of those that match it, the one with the most fixed parts, as the
 * portal's router ranks them, so that `/order` is never taken for a convention's slug; between
 * equals, the first.
 */
function find(pathname: string) {
  const parts = segmentsOf(pathname)
  let found: { route: Route; params: Record<string, string> } | null = null
  for (const candidate of ROUTES) {
    const params = paramsOf(candidate.segments, parts)
    if (params && (!found || fixedParts(candidate) > fixedParts(found.route))) {
      found = { route: candidate, params }
    }
  }
  return found
}

/**
 * The route of an address and what the address holds, as the portal's router reads it: with or
 * without a slash at the end, the fixed parts in any case, the others decoded. Null for an
 * address of no route, with an empty part or with a broken encoding.
 */
export function matchRoute(pathname: string) {
  const found = find(pathname)
  return found && { path: found.route.path, params: found.params }
}

/**
 * The head of the page at an address. It fails when a read of the API fails: the caller decides
 * what a page gets instead.
 */
export async function pageHead(pathname: string, context: HeadContext): Promise<PageHead> {
  const found = find(pathname)
  if (!found) return notThere(context.translators)
  const path = pathname.replace(/\/+$/, '') || '/'
  return found.route.head(found.params, context, path)
}
