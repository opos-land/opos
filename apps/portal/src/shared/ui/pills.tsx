import { cn } from 'cn'
import { type ReactNode } from 'react'
import { Link, type To } from 'react-router'

/**
 * A pill: one of a row of choices that switch what is below, such as the days of a programme or
 * the steps of an order. The open one is filled with the first color.
 */
export const pillClass =
  'inline-flex h-8 items-center justify-center gap-2 rounded-full border px-4 text-body whitespace-nowrap'
export const pillOpenClass = 'border-primary bg-primary text-primary-foreground font-semibold'
/** The open pill's look on a choice while it is checked, for a pill that is a radio button. */
export const pillCheckedClass =
  'data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground data-checked:font-semibold data-checked:hover:bg-primary'
export const pillClosedClass = 'bg-background hover:bg-secondary'

/** The tabs of a page: pills, each a link that switches what is below. */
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
        className={cn(pillClass, current ? pillOpenClass : pillClosedClass, className)}
      >
        {children}
      </Link>
    </li>
  )
}
