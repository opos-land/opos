import { Trans, useLingui } from '@lingui/react/macro'
import { type ReactNode } from 'react'
import { errorMessage } from '@opos/i18n/errors'
import { describeError } from '../lib/errors'
import { useScreenTitle } from '../lib/page-title'
import { Alert, AlertTitle } from './alert'
import { Button } from './button'

/** An API error, shown by its code through the catalog. */
export function ErrorMessage({ error }: { error: unknown }) {
  const { i18n } = useLingui()
  if (!error) return null
  const { message, values } = describeError(error)
  return (
    <Alert variant="destructive">
      <AlertTitle>{i18n._({ ...message, values })}</AlertTitle>
    </Alert>
  )
}

/** The result of an action that succeeded, announced politely. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <Alert role="status">
      <AlertTitle>{children}</AlertTitle>
    </Alert>
  )
}

/** Shown when the account could not be asked for: nobody is signed out meanwhile. */
export function UnavailableView({ onRetry }: { onRetry: () => void }) {
  const { i18n } = useLingui()
  return (
    <section className="flex max-w-xl flex-col items-start gap-3 p-8">
      <p role="alert" className="text-sm">
        {i18n._(errorMessage('server.unavailable'))}
      </p>
      <Button variant="outline" onClick={onRetry}>
        <Trans>Try again</Trans>
      </Button>
    </section>
  )
}

export function NotFoundView() {
  const { t } = useLingui()
  useScreenTitle(t`Page not found`)
  return (
    <section className="flex max-w-xl flex-col gap-2 p-8">
      <h1 className="text-xl font-semibold">
        <Trans>Page not found</Trans>
      </h1>
      <p className="text-muted-foreground text-sm">
        <Trans>We could not find what you are looking for.</Trans>
      </p>
    </section>
  )
}

/** What a screen that failed to draw shows in its place; the error is reported before. */
export function ErrorView() {
  const { t } = useLingui()
  useScreenTitle(t`Something went wrong`)
  return (
    <section className="flex max-w-xl flex-col items-start gap-3 p-8">
      <h1 className="text-xl font-semibold">
        <Trans>Something went wrong</Trans>
      </h1>
      <p className="text-muted-foreground text-sm">
        <Trans>This page could not be shown because of an error on our side.</Trans>
      </p>
      <Button variant="outline" onClick={() => window.location.reload()}>
        <Trans>Reload the page</Trans>
      </Button>
    </section>
  )
}
