import { useLingui } from '@lingui/react/macro'
import { type AgeBand, type Offer } from '@opos/contract'
import { Alert, AlertDescription, AlertTitle } from '../../../shared/ui'
import { bandMessage, bandTitle, blockedBands } from '../model/age-bands'

/**
 * What the edition says to an age band (docs/specs/0026-age-band-messages-and-blocks.md, A3, A6
 * and A7): its message under the band's name and years, alike in the shop and in checkout. A band
 * the edition says nothing to shows nothing.
 */
export function BandNotice({ offer, band }: { offer: Offer; band: AgeBand }) {
  const { i18n } = useLingui()
  const message = bandMessage(offer, band)
  if (message === null) return null
  return (
    <Alert role="status">
      <AlertTitle>{bandTitle(band, offer.ageBands, i18n)}</AlertTitle>
      <AlertDescription className="whitespace-pre-line">{message}</AlertDescription>
    </Alert>
  )
}

/** The notice of each band the edition blocks, which the shop says before its ticket types (A6). */
export function BlockedBandNotices({ offer }: { offer: Offer }) {
  return (
    <>
      {blockedBands(offer).map((band) => (
        <BandNotice key={band} offer={offer} band={band} />
      ))}
    </>
  )
}
