import { Trans } from '@lingui/react/macro'
import { type ReactNode } from 'react'
import { Page } from '../../../shared/ui'

/**
 * The frame of the screens around sign-in: a heading and one index card of content, filed under
 * the account it leads to.
 */
export function AuthCard({
  title,
  lead,
  children,
}: {
  title: ReactNode
  lead?: ReactNode
  children: ReactNode
}) {
  return (
    <Page title={title} lead={lead}>
      <div className="flex flex-col">
        <p className="index-tab">
          <Trans>Your account</Trans>
        </p>
        <div className="index-card flex flex-col gap-4 p-4 text-sm">{children}</div>
      </div>
    </Page>
  )
}
