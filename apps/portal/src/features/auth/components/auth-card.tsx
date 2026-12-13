import { Trans } from '@lingui/react/macro'
import { type ReactNode } from 'react'
import { FormSkeleton, Page, PageSkeleton } from '../../../shared/ui'

/** The index card of content, filed under the account it leads to, which both frames hold. */
function AccountCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <p className="index-tab">
        <Trans>Your account</Trans>
      </p>
      <div className="index-card flex flex-col gap-4 p-4 text-body">{children}</div>
    </div>
  )
}

/** An `AuthCard` while its screen waits: the title when it is known, and the fields of its form. */
export function AuthCardSkeleton({
  title,
  lead,
  fields,
}: {
  title?: ReactNode
  lead?: ReactNode
  fields: number
}) {
  return (
    <PageSkeleton title={title} lead={lead} back={false}>
      <AccountCard>
        <FormSkeleton fields={fields} />
      </AccountCard>
    </PageSkeleton>
  )
}

/** The frame of the screens around sign-in: a heading and one index card of content. */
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
      <AccountCard>{children}</AccountCard>
    </Page>
  )
}
