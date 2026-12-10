import { Trans } from '@lingui/react/macro'
import { Alert, AlertDescription } from '../../../shared/ui'

/**
 * Says that the page shows what only the edition's organizers see yet
 * (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, P2): an edition not published, a
 * shop not open, or both. A shop in test mode is told as one in which its organizers order, each
 * order a test order (docs/specs/0023-test-a-shop-with-a-test-account.md, O1). A page anyone sees
 * says nothing. A shop shown at a moment to come names it
 * (docs/adr/0163-preview-a-shop-at-a-moment-its-orgs-choose.md).
 */
export function PreviewNotice({
  unpublished = false,
  shopClosed = false,
  testing = false,
  moment,
}: {
  unpublished?: boolean
  shopClosed?: boolean
  testing?: boolean
  /** The moment to come the offer is shown at, as the convention's date and hour. */
  moment?: string
}) {
  if (!unpublished && !shopClosed && !testing && !moment) return null
  return (
    <Alert role="status">
      <AlertDescription>
        {unpublished && (
          <p>
            <Trans>This edition is not published. Only its organizers see this page.</Trans>
          </p>
        )}
        {testing ? (
          <p>
            <Trans>
              The shop is in test mode. Only the organizers order in it, and each order is a test
              order: it is paid through the convention’s test account, which takes no money, it
              admits nobody, and it goes when the test ends.
            </Trans>
          </p>
        ) : (
          shopClosed && (
            <p>
              <Trans>
                The shop is not open yet. Only the organizers see its offer, and nothing can be
                ordered.
              </Trans>
            </p>
          )
        )}
        {moment && (
          <p>
            <Trans>The offer is shown as it stands on {moment}.</Trans>
          </p>
        )}
      </AlertDescription>
    </Alert>
  )
}
