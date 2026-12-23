import { type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { type TenantStage } from '@opos/contract'

/** How far a convention has come, in words. */
export const STAGE_LABELS: Record<TenantStage, MessageDescriptor> = {
  'no-edition': msg({ message: 'No edition', comment: 'How far a convention has come' }),
  edition: msg({ message: 'Edition not published', comment: 'How far a convention has come' }),
  published: msg({ message: 'Edition published', comment: 'How far a convention has come' }),
  'open-shop': msg({ message: 'Shop open', comment: 'How far a convention has come' }),
}
