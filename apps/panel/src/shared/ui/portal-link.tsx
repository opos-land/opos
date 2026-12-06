import { Trans } from '@lingui/react/macro'
import { cn } from 'cn'
import { ExternalLink } from 'lucide-react'
import { type ReactNode } from 'react'
import { portalUrl } from '../lib/portal'
import { buttonVariants } from './button'

/**
 * A page of the portal, opened in a new tab, with what the portal may ask first: a sign-in of its
 * own with the same account, since the panel's does not carry over
 * (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, N1). `hint` says more of what
 * the page shows.
 */
export function PortalLink({
  path,
  hint,
  children,
}: {
  path: string
  hint?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      <a
        href={portalUrl(path)}
        target="_blank"
        rel="noreferrer"
        className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
      >
        {children}
        <ExternalLink aria-hidden />
      </a>
      <p className="text-muted-foreground max-w-2xl text-sm">
        {hint && <>{hint} </>}
        <Trans>If the portal asks you to sign in, use the same account.</Trans>
      </p>
    </div>
  )
}
