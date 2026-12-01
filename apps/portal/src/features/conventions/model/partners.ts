import { PARTNER_SIZES, type PartnerSize, type PublicPartnerSection } from '@opos/contract'

type Shown = PublicPartnerSection['partners'][number]

/**
 * The partners of a section by size, the large ones first and each size in the order the API
 * gave (docs/specs/0018-edition-partners.md, D2); a size none of them has is left out.
 */
export function bySize(partners: readonly Shown[]): { size: PartnerSize; partners: Shown[] }[] {
  return PARTNER_SIZES.map((size) => ({
    size,
    partners: partners.filter((partner) => partner.size === size),
  })).filter((group) => group.partners.length > 0)
}

/**
 * The place a partner's logo fills, in CSS pixels, four wide by three high: a larger partner, a
 * larger logo (docs/specs/0018-edition-partners.md, D2). The variant of each size is drawn at
 * twice it.
 */
export const LOGO_PLACE: Record<PartnerSize, { width: number; height: number }> = {
  large: { width: 295, height: 221 },
  medium: { width: 180, height: 135 },
  small: { width: 121, height: 91 },
}

/** The address a shown partner's logo is served from in one of its sizes, without sign-in. */
export const partnerLogoUrl = (
  apiUrl: string,
  tenantSlug: string,
  fileId: string,
  size: PartnerSize,
) => `${apiUrl.replace(/\/+$/, '')}/public/tenants/${tenantSlug}/partner-files/${fileId}/${size}`
