import { Trans } from '@lingui/react/macro'
import { type Member } from '@opos/contract'

/** The role of a member or of an invitation in words. */
export const RoleText = ({ role }: { role: Member['role'] }) =>
  role === 'head' ? <Trans>Head organizer</Trans> : <Trans>Organizer</Trans>
