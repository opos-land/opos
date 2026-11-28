import { cn } from 'cn'
import { type ReactNode, useId } from 'react'

export const linkClass = 'text-primary underline underline-offset-4'

/** A link on a page's plate, where the color of a link on the paper would not be read. */
export const plateLinkClass =
  'text-plate-foreground underline underline-offset-4 focus-visible:outline-plate-foreground'

/**
 * One screen of the portal. It opens on a folder, a plate in the screen's column: the way back,
 * the heading, an optional lead, what else the page puts there and the page's own actions; a
 * wide screen has room beside the heading for an aside, which a phone leaves out. A folder filed
 * under something, such as an edition under its dates, says so on a tab at its upper left corner.
 * Tabs that switch what is below stand right under the folder. The content follows in the
 * screen's column: at a width for reading, or the whole column for a page that asks. What a page
 * puts below runs across the window, and holds its own column.
 */
export function Page({
  title,
  lead,
  back,
  tab,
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
  tab?: ReactNode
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
      <header className="page-column flex flex-col pt-4 lg:pt-8">
        {tab && (
          <p
            data-slot="folder-tab"
            className="index-tab bg-plate text-highlight dark:border-plate min-h-8 border-transparent shadow-none lg:min-h-10 lg:px-5.5 lg:text-[0.9375rem]"
          >
            {tab}
          </p>
        )}
        <div
          data-slot="folder"
          className={cn(
            'bg-plate text-plate-foreground rounded-[1.125rem] px-5 pt-7 pb-8 lg:rounded-3xl lg:px-12 lg:py-14',
            tab && 'rounded-tl-none lg:rounded-tl-none',
          )}
        >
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
        </div>
        {tabs && <div className="pt-4 lg:pt-6">{tabs}</div>}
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

/**
 * A titled block of a page: an index card, named on its tab. The tab is the block's heading.
 */
export function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="flex flex-col">
      <h2 id={headingId} className="index-tab">
        {title}
      </h2>
      <div className="index-card flex flex-col gap-4 p-4 text-sm">{children}</div>
    </section>
  )
}
