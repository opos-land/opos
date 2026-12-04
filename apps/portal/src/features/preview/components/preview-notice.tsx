import { Trans } from '@lingui/react/macro'
import { Alert, AlertDescription } from '../../../shared/ui'

/**
 * Says that the page shows what only the edition's organizers see yet
 * (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, P2): an edition not published, a
 * shop not open, or both. A page anyone sees says nothing.
 */
export function PreviewNotice({
  unpublished = false,
  shopClosed = false,
}: {
  unpublished?: boolean
  shopClosed?: boolean
}) {
  if (!unpublished && !shopClosed) return null
  return (
    <Alert role="status">
      <AlertDescription>
        {unpublished && (
          <p>
            <Trans>This edition is not published. Only its organizers see this page.</Trans>
          </p>
        )}
        {shopClosed && (
          <p>
            <Trans>
              The shop is not open yet. Only the organizers see its offer, and nothing can be
              ordered.
            </Trans>
          </p>
        )}
      </AlertDescription>
    </Alert>
  )
}
