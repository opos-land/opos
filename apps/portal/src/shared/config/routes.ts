export const PRIVACY_PATH = '/privacy'

/** The pages a shop's verification link opens, each with the token after the `#`. */
export const VERIFY_PATH = '/verify'

/** What OPOS gives a convention, for whoever runs one, linked from the footer. */
export const ORGANIZERS_PATH = '/for-organizers'

/** The platform's terms, linked from registration and from where a profile is published. */
export const TERMS_PATH = '/terms'

/** Where an account changes its profile. */
export const MY_PROFILE_PATH = '/account/profile'

/** The account's orders in every convention, by edition. */
export const MY_ORDERS_PATH = '/account/orders'

/** One order of the account, under its orders, by its convention and its identifier. */
export const myOrderPath = (tenantSlug: string, orderId: string) =>
  `${MY_ORDERS_PATH}/${tenantSlug}/${orderId}`

/** The page of a published profile, by the identifier its address holds. */
export const profilePath = (profileId: string) => `/profiles/${profileId}`

/**
 * A convention's page, at the root of the portal beside the portal's own pages, whose names a
 * convention's slug never takes (RESERVED_TENANT_SLUGS of packages/db).
 */
export const conventionPath = (tenantSlug: string) => `/${tenantSlug}`

/** An edition's page, under its convention's. */
export const editionPath = (tenantSlug: string, editionSlug: string) =>
  `${conventionPath(tenantSlug)}/${editionSlug}`

/**
 * An edition's shop, under the edition's page; a preview's at the moment `at` names
 * (docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md).
 */
export const shopPath = (tenantSlug: string, editionSlug: string, at?: string | null) => {
  const path = `${editionPath(tenantSlug, editionSlug)}/shop`
  return at ? `${path}?${new URLSearchParams({ at }).toString()}` : path
}

/**
 * The shop's checkout, started from a ticket type or as an addition to a paid order; a preview's
 * at the moment its offer is shown at.
 */
export const checkoutPath = (
  tenantSlug: string,
  editionSlug: string,
  start: { ticketType: string; at?: string } | { extends: string },
) => {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(start)) if (value !== undefined) query.set(key, value)
  return `${shopPath(tenantSlug, editionSlug)}/checkout?${query.toString()}`
}

/** The result of an order placed in the shop. */
export const resultPath = (tenantSlug: string, editionSlug: string, orderId: string) =>
  `${shopPath(tenantSlug, editionSlug)}/result/${orderId}`

/** Where a signed-in user lands when nothing else asked for a page. */
export const SIGNED_IN_HOME = '/account'
