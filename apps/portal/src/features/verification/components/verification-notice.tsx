import { Trans } from '@lingui/react/macro'
import { Alert, AlertDescription } from '../../../shared/ui'

/**
 * Every page under a verification link says so (docs/specs/0031-shop-verification-link.md, V6):
 * it is shown for verification, and the shop does not sell yet. It speaks to whoever holds the
 * link, not to the convention's organizers.
 */
export function VerificationNotice() {
  return (
    <Alert role="status">
      <AlertDescription>
        <Trans>
          This page is shown for verification. The shop does not sell yet, and nothing can be
          ordered.
        </Trans>
      </AlertDescription>
    </Alert>
  )
}
