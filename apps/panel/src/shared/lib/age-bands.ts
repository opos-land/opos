import { msg } from '@lingui/core/macro'
import { type MessageDescriptor } from '@lingui/core'
import { type AgeBand } from '@opos/contract'

/** What each age band is called, for every screen that names one. */
export const AGE_BAND_LABELS: Record<AgeBand, MessageDescriptor> = {
  child: msg`Child`,
  teen: msg`Teen`,
  adult: msg`Adult`,
  senior: msg`Senior`,
}
