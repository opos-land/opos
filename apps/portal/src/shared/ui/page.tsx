import { cn } from 'cn'
import { type ReactNode, useId } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from './card'

export const linkClass = 'text-primary underline underline-offset-4'

/** A link on a page's plate, where the color of a link on the paper would not be read. */
export const plateLinkClass =
  'text-plate-foreground underline underline-offset-4 focus-visible:outline-plate-foreground'

/**
 * One screen of the portal. It opens on a plate, edge to edge on a phone: the way back, the
 * heading, an optional lead, the page's own actions and, last, tabs that switch what is below.
 * The content follows in one column.
 */
export function Page({
  title,
  lead,
  back,
  actions,
  tabs,
  children,
}: {
  title: ReactNode
  lead?: ReactNode
  back?: ReactNode
  actions?: ReactNode
  tabs?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-6 pb-6">
      <header
        className={cn(
          'bg-plate text-plate-foreground -mx-4 flex flex-col gap-2 px-4 pt-4 sm:mx-0 sm:mt-6 sm:rounded-t-3xl sm:px-6 sm:pt-6',
          // Tabs stand on the plate's lower edge, so it stays straight under them.
          tabs ? 'pb-0' : 'rounded-b-3xl pb-5 sm:pb-6',
        )}
      >
        {back && <p className="text-sm">{back}</p>}
        <h1 className="text-[1.75rem] leading-[1.1] font-extrabold tracking-tight text-balance">
          {title}
        </h1>
        {lead && <p>{lead}</p>}
        {actions && <div className="flex flex-wrap gap-3 pt-2">{actions}</div>}
        {tabs && <div className="pt-3">{tabs}</div>}
      </header>
      {children}
    </section>
  )
}

/** A titled block of a page, on its own surface. */
export function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId}>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id={headingId}>{title}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">{children}</CardContent>
      </Card>
    </section>
  )
}
