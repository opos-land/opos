import { cn } from 'cn'
import { type ReactNode } from 'react'
import { Link, type To } from 'react-router'
import { buttonVariants } from './button'

/** A focus ring the plate does not swallow. */
const onPlate = 'focus-visible:border-plate-foreground focus-visible:ring-plate-foreground/50'

/** The one call to action of a plate: the mustard, which means a choice. */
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
 * A pill: one of a row of choices that switch what is below, such as the days of a programme or
 * the steps of an order. The open one is filled with the first color.
 */
export const pillClass =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border px-4 text-sm leading-tight font-semibold whitespace-nowrap'
export const pillOpenClass = 'border-primary bg-primary text-primary-foreground font-bold'
export const pillClosedClass = 'border-input hover:bg-secondary'

/** The tabs of a page, right under its folder: pills, each a link that switches what is below. */
export function PageTabs({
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
      <ul className={cn('flex flex-wrap gap-2', className)}>{children}</ul>
    </nav>
  )
}

/** One tab of a page. */
export function PageTab({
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
    <li>
      <Link
        to={to}
        replace={replace}
        aria-current={current ? 'page' : undefined}
        className={cn(pillClass, current ? pillOpenClass : pillClosedClass, 'lg:px-5', className)}
      >
        {children}
      </Link>
    </li>
  )
}
