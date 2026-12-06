import { cn } from 'cn'
import { type ReactNode, useId } from 'react'

export const linkClass = 'text-primary underline underline-offset-4'

/** A link on a page's plate, where the color of a link on the paper would not be read. */
export const plateLinkClass =
  'text-plate-foreground underline underline-offset-4 focus-visible:outline-plate-foreground'

export const pageFolderRowClass =
  'page-column flex flex-wrap items-end gap-x-16 gap-y-10 pt-8.5 pb-8.5 lg:pt-14 lg:pb-14'
export const pageHeadingColumnClass = 'flex min-w-0 flex-[1_1_27.5rem] flex-col gap-3 lg:gap-4'
export const pageHeadingClass =
  'max-w-[18em] text-[1.75rem] leading-[1.1] font-extrabold tracking-tight text-balance md:text-[2.5rem] lg:text-[3.25rem] lg:leading-[1.05] lg:tracking-[-0.025em]'
export const pageBodyClass = 'page-column pt-5.5 pb-8 lg:pt-10 lg:pb-18'

/**
 * One screen of the portal. It opens right at the top on a folder, a plate that runs across the
 * window with square corners and holds its words in the screen's column: the way back, the
 * heading, an optional lead, what else the page puts there and the page's own actions; a wide
 * screen has room beside the heading for an aside, which a phone leaves out unless the page keeps
 * it there, under the heading. Nothing stands above
 * the folder. Tabs that switch what is below stand right under it. The content follows in the
 * screen's column: at a width for reading, or the whole column for a page that asks. What a page
 * puts below runs across the window, and holds its own column.
 */
export function Page({
  title,
  lead,
  back,
  extra,
  actions,
  aside,
  asideOnPhones = false,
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
  asideOnPhones?: boolean
  tabs?: ReactNode
  width?: 'text' | 'wide'
  below?: ReactNode
  children: ReactNode
}) {
  return (
    <section data-slot="page" className="flex flex-col">
      <header className="flex flex-col">
        <div data-slot="folder" className="bg-plate text-plate-foreground">
          <div className={pageFolderRowClass}>
            <div className={pageHeadingColumnClass}>
              {back && <p className="text-sm">{back}</p>}
              <h1 className={pageHeadingClass}>{title}</h1>
              {lead && <p className="text-plate-foreground/85 max-w-xl lg:text-lg">{lead}</p>}
              {extra}
              {actions && <div className="flex flex-wrap gap-3 pt-2">{actions}</div>}
            </div>
            {aside && (
              <div
                className={cn(
                  'flex-[0_1_23.75rem]',
                  asideOnPhones ? 'min-w-0 basis-full sm:basis-auto' : 'hidden lg:block',
                )}
              >
                {aside}
              </div>
            )}
          </div>
        </div>
        {tabs && <div className="page-column pt-4 lg:pt-6">{tabs}</div>}
      </header>
      <div className={pageBodyClass}>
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

/**
 * A titled block of a page: an index card, named on its tab. The tab is the block's heading, of
 * the level the page's outline gives it.
 */
export function Section({
  title,
  level = 2,
  className,
  children,
}: {
  title: ReactNode
  level?: 2 | 3
  /** The card's own spacing and type, where a page needs other than a block of settings. */
  className?: string
  children: ReactNode
}) {
  const headingId = useId()
  const Heading = level === 3 ? 'h3' : 'h2'
  return (
    <section aria-labelledby={headingId} className="flex flex-col">
      <Heading id={headingId} className="index-tab">
        {title}
      </Heading>
      <div className={cn('index-card flex flex-col gap-4 p-4 text-sm', className)}>{children}</div>
    </section>
  )
}
