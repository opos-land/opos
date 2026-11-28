import { cn } from 'cn'
import { type ReactNode, useId } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from './card'

export const linkClass = 'text-primary underline underline-offset-4'

/** A link on a page's plate, where the color of a link on the paper would not be read. */
export const plateLinkClass =
  'text-plate-foreground underline underline-offset-4 focus-visible:outline-plate-foreground'

/**
 * One screen of the portal. It opens on a plate that runs across the window, its lower edge
 * straight: the way back, the heading, an optional lead, what else the page puts there, the
 * page's own actions and, last, tabs that switch what is below; a wide screen has room beside
 * the heading for an aside, which a phone leaves out. The content follows in the screen's
 * column: at a width for reading, or the whole column for a page that asks. What a page puts
 * below runs across the window again, and holds its own column.
 */
export function Page({
  title,
  lead,
  back,
  extra,
  actions,
  aside,
  tabs,
  width = 'text',
  below,
  children,
}: {
  title: ReactNode
  lead?: ReactNode
  back?: ReactNode
  extra?: ReactNode
  actions?: ReactNode
  aside?: ReactNode
  tabs?: ReactNode
  width?: 'text' | 'wide'
  below?: ReactNode
  children: ReactNode
}) {
  return (
    <section data-slot="page" className="flex flex-col">
      <header className="bg-plate text-plate-foreground">
        <div className={cn('page-column pt-8.5 lg:pt-14', tabs ? 'pb-0' : 'pb-8.5 lg:pb-14')}>
          <div className="flex flex-wrap items-end gap-x-16 gap-y-10">
            <div className="flex min-w-0 flex-[1_1_27.5rem] flex-col gap-3 lg:gap-4">
              {back && <p className="text-sm">{back}</p>}
              <h1 className="max-w-[18em] text-[1.75rem] leading-[1.1] font-extrabold tracking-tight text-balance md:text-[2.5rem] lg:text-[3.25rem] lg:leading-[1.05] lg:tracking-[-0.025em]">
                {title}
              </h1>
              {lead && <p className="text-plate-foreground/85 max-w-xl lg:text-lg">{lead}</p>}
              {extra}
              {actions && <div className="flex flex-wrap gap-3 pt-2">{actions}</div>}
            </div>
            {aside && <div className="hidden flex-[0_1_23.75rem] lg:block">{aside}</div>}
          </div>
          {/* Tabs stand on the plate's lower edge. */}
          {tabs && <div className="pt-6 lg:pt-12">{tabs}</div>}
        </div>
      </header>
      <div className="page-column pt-5.5 pb-8 lg:pt-10 lg:pb-18">
        <div
          data-width={width}
          className={cn('flex flex-col gap-6', width === 'text' && 'max-w-2xl')}
        >
          {children}
        </div>
      </div>
      {below}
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
