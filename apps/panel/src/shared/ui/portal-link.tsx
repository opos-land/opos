import { cn } from 'cn'
import { ExternalLink } from 'lucide-react'
import { type ReactNode } from 'react'
import { portalUrl } from '../lib/portal'
import { buttonVariants } from './button'

/**
 * A page of the portal, opened in a new tab. The portal shares the panel's sign-in, so the page
 * opens signed in with the same account (docs/ARCHITECTURE.md, Sessions and sign-in). `hint` says
 * more of what the page shows.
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
      {hint && <p className="text-muted-foreground max-w-2xl text-sm">{hint}</p>}
    </div>
  )
}
