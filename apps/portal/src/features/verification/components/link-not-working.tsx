import { Trans } from '@lingui/react/macro'
import { Page } from '../../../shared/ui'

/**
 * What a link that does not open says, and nothing else
 * (docs/specs/0030-shop-verification-link.md, E4): the same for an ended link, an expired one, one
 * of a suspended convention and a text nobody made, and no word of the edition.
 */
export function LinkNotWorking() {
  return <Page title={<Trans>This link does not work.</Trans>}>{null}</Page>
}
