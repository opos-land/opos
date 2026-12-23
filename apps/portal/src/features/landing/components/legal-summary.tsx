import { Trans } from '@lingui/react/macro'
import { type ReactNode, useId } from 'react'
import { Alert, AlertDescription, AlertTitle } from '../../../shared/ui'

/**
 * The summary in plain language above a legal document, in the reader's language. It binds
 * nothing, and its last sentence says so and points to the Polish document under it
 * (docs/adr/0201-bind-the-legal-documents-in-polish-under-a-summary-in-plain-language.md). A note,
 * not an alert: it is read with the page and announces nothing.
 */
export function LegalSummary({ children, binding }: { children: ReactNode; binding: ReactNode }) {
  const titleId = useId()
  return (
    <Alert variant="info" role="note" aria-labelledby={titleId}>
      <AlertTitle>
        <h2 id={titleId} className="text-heading">
          <Trans>In short</Trans>
        </h2>
      </AlertTitle>
      <AlertDescription className="flex flex-col gap-3 pt-2 break-words">
        <ul className="flex list-disc flex-col gap-2 pl-5">{children}</ul>
        <p>{binding}</p>
      </AlertDescription>
    </Alert>
  )
}
