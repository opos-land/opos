import { cn } from 'cn'
import { type ReactNode } from 'react'
import { Link, type To } from 'react-router'
import { buttonVariants } from './button'

/** A focus ring the plate does not swallow. */
const onPlate = 'focus-visible:border-plate-foreground focus-visible:ring-plate-foreground/50'

/** The one call to action of a plate: the peach, which means a choice. */
export const plateButtonClass = cn(
  buttonVariants(),
  onPlate,
  'bg-highlight text-highlight-foreground hover:bg-highlight/85 lg:h-12 lg:px-5.5 lg:text-base',
)

/** Another action of a plate, drawn in the plate's own ink. */
export const plateOutlineButtonClass = cn(
  buttonVariants({ variant: 'outline' }),
  onPlate,
  'border-plate-foreground/55 text-plate-foreground hover:bg-plate-foreground/10 hover:text-plate-foreground dark:border-plate-foreground/55 dark:hover:bg-plate-foreground/10 bg-transparent lg:h-12 lg:px-5.5 lg:text-base dark:bg-transparent',
)

/**
 * Tabs on the lower edge of a page's plate, each a link that switches what is below. On a phone
 * they share the width; on a wide screen each keeps its own.
 */
export function PlateTabs({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <nav aria-label={label}>
      <ul
        className={cn('grid auto-cols-fr grid-flow-col gap-1 overflow-x-auto lg:flex', className)}
      >
        {children}
      </ul>
    </nav>
  )
}

/** One tab of a plate; the open one takes the color of the page below it. */
export function PlateTab({
  to,
  current,
  replace = true,
  className,
  children,
}: {
  to: To
  current: boolean
  replace?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <li className="lg:min-w-40">
      <Link
        to={to}
        replace={replace}
        aria-current={current ? 'page' : undefined}
        className={cn(
          'flex h-full flex-col items-center justify-center rounded-t-[0.875rem] px-2 pt-[0.6875rem] pb-3 text-center text-[0.9375rem] leading-tight font-bold lg:px-6 lg:pt-3 lg:pb-[0.8125rem]',
          current
            ? 'bg-background text-foreground'
            : 'text-plate-foreground/85 hover:bg-plate-foreground/10 focus-visible:outline-plate-foreground',
          className,
        )}
      >
        {children}
      </Link>
    </li>
  )
}
