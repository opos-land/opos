import { Trans } from '@lingui/react/macro'
import { Notice } from '../../../shared/ui'

/**
 * Says that an order is a test order, placed while its shop was in test mode
 * (docs/specs/0023-test-a-shop-with-a-test-account.md, O4).
 */
export function TestOrderNotice() {
  return (
    <Notice>
      <Trans>
        This is a test order, placed while the shop was in test mode. It admits nobody, and it goes
        when the test ends.
      </Trans>
    </Notice>
  )
}
