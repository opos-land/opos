import { cn } from 'cn'
import { type ReactNode, useId } from 'react'

export const linkClass = 'text-primary underline underline-offset-4'

/** A link in muted text, the footer's and the seller band's: underlined, in the text's colour. */
export const quietLinkClass = 'underline decoration-1 underline-offset-4'

/** A link that stands alone, as the seller's email address: tall enough for a finger. */
export const tapTargetClass = 'inline-flex min-h-11 items-center'

/**
 * A link whose press stretches over the card that holds it, `relative`: the whole card opens what
 * the link names, and the focus ring goes round the card. Its radius is the card's, given by the
 * caller on `after:`.
 */
export const stretchedLinkClass =
  'after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2'

/**
 * The hero that opens every page, the home page's as well: on the paper, in the column, its words
 * beside the aside on a wide screen and over it on a phone.
 */
export const heroClass =
  'page-column flex flex-col gap-6 pt-8 pb-8 lg:flex-row lg:gap-4 lg:pt-10 lg:pb-9.25'
/** The heading of a page, in its hero. */
export const pageHeadingClass = 'text-title sm:text-display text-balance'
/** The lead under it. */
export const heroLeadClass = 'text-body max-w-xl'
/** The row of the hero's actions. */
export const heroActionsClass = 'flex flex-wrap gap-3 pt-1'
/** The aside beside the heading, such as a card; a phone stands it under the heading. */
export const heroAsideClass = 'w-full self-start lg:w-74.5 lg:shrink-0'
/** The column of the heading, its lead and actions. */
export const heroColumnClass = 'flex min-w-0 flex-col gap-3 lg:flex-1'
const pageBodyClass = 'page-column pt-4 pb-8 lg:pb-18'

/**
 * The frame of a screen, shared by `Page` and the skeleton that stands for it: the hero with the
 * heading column (`head`, then the lead, what else the page puts there and its actions) and the
 * aside, the tabs under the hero and the body at the asked width, then what runs across the
 * window.
 */
export function PageFrame({
  head,
  lead,
  extra,
  actions,
  aside,
  asideOnPhones = false,
  tabs,
  width = 'text',
  below,
  children,
}: {
  /** What opens the heading column: the way back and the heading. */
  head: ReactNode
  lead?: ReactNode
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
        <div data-slot="hero" className={heroClass}>
          <div className={heroColumnClass}>
            {head}
            {lead && <p className={heroLeadClass}>{lead}</p>}
            {extra}
            {actions && <div className={heroActionsClass}>{actions}</div>}
          </div>
          {aside && (
            <div className={cn(heroAsideClass, !asideOnPhones && 'hidden lg:block')}>{aside}</div>
          )}
        </div>
        {tabs && <div className="page-column">{tabs}</div>}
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
 * One screen of the portal. It opens right at the top on its hero, on the paper and in the
 * screen's column as the home page's: the way back, the heading, an optional lead, what else the
 * page puts there and the page's own actions; a wide screen has room beside the heading for an
 * aside, which a phone leaves out unless the page keeps it there, under the heading. Nothing
 * stands above the hero. Tabs that switch what is below stand right under it. The content follows
 * in the screen's column: at a width for reading, or the whole column for a page that asks. What
 * a page puts below runs across the window, and holds its own column.
 */
export function Page({
  title,
  back,
  ...frame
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
    <PageFrame
      {...frame}
      head={
        <>
          {back && <p className="text-body">{back}</p>}
          <h1 className={pageHeadingClass}>{title}</h1>
        </>
      }
    />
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
