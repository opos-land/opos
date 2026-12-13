import { cn } from 'cn'
import { ExternalLink } from 'lucide-react'
import { type ReactNode } from 'react'
import { portalUrl } from '../lib/portal'
import { buttonVariants } from './button'

/**
 * Pages of the portal, each opened in a new tab. The portal shares the panel's sign-in, so a page
 * opens signed in with the same account (docs/ARCHITECTURE.md, Sessions and sign-in). `hint` says
 * more of what the pages show.
 */
export function PortalLinks({
  links,
  hint,
}: {
  links: readonly { path: string; label: ReactNode }[]
  hint?: ReactNode
}) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      <div className="flex flex-wrap gap-2">
        {links.map(({ path, label }) => (
          <a
            key={path}
            href={portalUrl(path)}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}
          >
            {label}
            <ExternalLink aria-hidden />
          </a>
        ))}
      </div>
      {hint && <p className="text-muted-foreground max-w-2xl text-sm">{hint}</p>}
    </div>
  )
}

/** A page of the portal, as `PortalLinks` opens it. */
export function PortalLink({
  path,
  hint,
  children,
}: {
  path: string
  hint?: ReactNode
  children: ReactNode
}) {
  return <PortalLinks links={[{ path, label: children }]} hint={hint} />
}
