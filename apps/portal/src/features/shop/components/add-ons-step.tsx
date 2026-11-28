import { Plural, Trans } from '@lingui/react/macro'
import { type Offer } from '@opos/contract'
import { env } from '../../../shared/config/env'
import { CheckCard, PictureGallery } from '../../../shared/ui'
import { useMoney } from '../hooks/use-money'
import { type Draft, offeredAddOns } from '../model/checkout'
import { addOnFileUrl } from '../model/files'

/**
 * The add-ons step (docs/specs/0004-checkout-and-orders.md, C10): each add-on offered with the
 * ticket type, a card ticked as a whole, with its price and its picture when it has one
 * (docs/specs/0003-catalog.md, A4). A headcount-only one says no place is reserved; a limited one
 * cannot be ticked once no place is left, and shows how many are left only below its threshold.
 * In "Buy more" an add-on bought already is marked and cannot be taken again
 * (docs/specs/0009-buyer-self-service.md, B3).
 */
export function AddOnsStep({
  tenantSlug,
  offer,
  draft,
  ranOut,
  change,
}: {
  /** The convention of the shop: the address of a picture names it. */
  tenantSlug: string
  offer: Offer
  draft: Draft
  /** The add-on that ran out since it was chosen, marked for the buyer. */
  ranOut: string | null
  change: (changes: Partial<Draft>) => void
}) {
  const money = useMoney(offer.currency)
  const toggle = (id: string, ticked: boolean) =>
    change({
      addOnIds: ticked ? [...draft.addOnIds, id] : draft.addOnIds.filter((own) => own !== id),
    })

  const ordered = new Set(draft.extending?.addOnIds)

  return (
    <ul className="flex flex-col gap-2.5">
      {offeredAddOns(offer, draft).map((addOn) => {
        const disabled =
          ordered.has(addOn.id) || (addOn.soldOut && !draft.addOnIds.includes(addOn.id))
        return (
          <li key={addOn.id}>
            <CheckCard
              title={addOn.name}
              aside={money(addOn.amountMinor)}
              checked={draft.addOnIds.includes(addOn.id)}
              disabled={disabled}
              onChange={(ticked) => toggle(addOn.id, ticked)}
            >
              {addOn.description && (
                <span className={disabled ? undefined : 'text-muted-foreground'}>
                  {addOn.description}
                </span>
              )}
              {addOn.kind === 'headcount' && (
                <span className={disabled ? undefined : 'text-muted-foreground'}>
                  <Trans>
                    This only tells the convention how many to expect: no place is reserved.
                  </Trans>
                </span>
              )}
              {ordered.has(addOn.id) && (
                <strong className="font-semibold">
                  <Trans>Already ordered.</Trans>
                </strong>
              )}
              {addOn.soldOut && (
                <strong className="font-semibold">
                  <Trans>No place is left.</Trans>
                </strong>
              )}
              {!addOn.soldOut && addOn.placesLeft !== null && (
                <strong className="font-semibold">
                  <Plural value={addOn.placesLeft} one="# place left." other="# places left." />
                </strong>
              )}
              {ranOut === addOn.id && (
                <strong className="text-destructive font-semibold">
                  <Trans>It ran out while you were ordering.</Trans>
                </strong>
              )}
              {addOn.picture && (
                // A button in the card opens the picture; it ticks nothing.
                <span className="mt-1">
                  <PictureGallery
                    name={addOn.name}
                    pictures={[
                      {
                        small: addOnFileUrl(
                          env.VITE_API_URL,
                          tenantSlug,
                          addOn.picture.fileId,
                          'small',
                        ),
                        large: addOnFileUrl(
                          env.VITE_API_URL,
                          tenantSlug,
                          addOn.picture.fileId,
                          'large',
                        ),
                        width: addOn.picture.width,
                        height: addOn.picture.height,
                      },
                    ]}
                  />
                </span>
              )}
            </CheckCard>
          </li>
        )
      })}
    </ul>
  )
}
