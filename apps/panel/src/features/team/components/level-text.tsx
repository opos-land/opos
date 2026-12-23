import { Trans } from '@lingui/react/macro'
import { type Member } from '@opos/contract'

/** A permission in words, of a member or of an invitation; a head has every one in full. */
export function LevelText({
  role,
  level,
}: {
  role: Member['role']
  level: Member['settingsAccess']
}) {
  if (role === 'head') return <Trans>Full access</Trans>
  if (level === 'write') return <Trans>Write</Trans>
  if (level === 'read') return <Trans>Read</Trans>
  return <Trans>No access</Trans>
}
