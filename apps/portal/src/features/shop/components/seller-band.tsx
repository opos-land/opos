import { Trans } from '@lingui/react/macro'
import { type ShopDocument, type ShownSeller } from '@opos/contract'
import { cn } from 'cn'
import { useId } from 'react'
import { env } from '../../../shared/config/env'
import { quietLinkClass } from '../../../shared/ui'
import { documentVersionUrl } from '../model/files'
import { addressOnOneLine, bandDocuments } from '../model/seller'

/** A link of the band: underlined as the footer's, and tall enough for a finger. */
const bandLink = cn(quietLinkClass, 'inline-flex min-h-11 items-center wrap-anywhere')

/**
 * The seller band (docs/specs/0029-seller-details-on-the-shops-pages.md, R1, R9-R11): the last
 * part of every page of the shop, right above the platform's footer. It names whom the buyer's
 * contract is with: the seller's name, address, register or tax number and contact email address,
 * and links the edition's shop terms and privacy policy. A page sets it in its `below`, and only
 * while it has a seller to name. What the convention wrote is shown as it is, never translated.
 */
export function SellerBand({
  tenantSlug,
  seller,
  documents,
}: {
  tenantSlug: string
  seller: ShownSeller
  /** The documents the shop links: the band takes the shop terms and the privacy policy. */
  documents: readonly ShopDocument[]
}) {
  const headingId = useId()
  const linked = bandDocuments(documents)

  return (
    <aside aria-labelledby={headingId} className="text-muted-foreground border-t text-body">
      <div className="page-column flex flex-col gap-1 pt-5 pb-3 lg:py-6">
        <h2 id={headingId} className="text-label">
          <Trans>Seller</Trans>
        </h2>
        <div className="flex flex-col lg:flex-row lg:flex-wrap lg:gap-x-16">
          <address className="flex min-w-0 flex-col gap-1 not-italic lg:flex-[999_1_20rem]">
            <span className="text-foreground font-semibold">{seller.name}</span>
            <span>{addressOnOneLine(seller.address)}</span>
            <span className="tabular-nums">{seller.registrationNumber}</span>
            <a href={`mailto:${seller.contactEmail}`} className={cn(bandLink, 'self-start')}>
              {seller.contactEmail}
            </a>
          </address>
          {linked.length > 0 && (
            <ul className="flex min-w-0 flex-col lg:flex-[1_1_15rem]">
              {linked.map((document) => (
                <li key={document.versionId}>
                  <a
                    href={documentVersionUrl(env.VITE_API_URL, tenantSlug, document.versionId)}
                    className={bandLink}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {document.title}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </aside>
  )
}
