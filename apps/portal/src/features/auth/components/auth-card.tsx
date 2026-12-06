import { Trans } from '@lingui/react/macro'
import { type ReactNode } from 'react'
import { FormSkeleton, Page, PageSkeleton } from '../../../shared/ui'

/**
 * The frame of the screens around sign-in: a heading and one index card of content, filed under
 * the account it leads to.
 */
function Card({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <p className="index-tab">
        <Trans>Your account</Trans>
      </p>
      <div className="index-card flex flex-col gap-4 p-4 text-sm">{children}</div>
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
      <Card>
        <FormSkeleton fields={fields} />
      </Card>
    </PageSkeleton>
  )
}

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
      <Card>{children}</Card>
    </Page>
  )
}
