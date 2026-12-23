import { type ReactNode } from 'react'
import { Link } from 'react-router'

/** Numbers side by side, each with what it counts over it: one group a section. */
export function Tiles({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">{children}</dl>
}

/** A number, what it counts and, under it, what it is to be read against; `to` leads to its list. */
export function Tile({
  label,
  value,
  note,
  to,
}: {
  label: ReactNode
  value: ReactNode
  note?: ReactNode
  to?: string
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-muted-foreground text-body">
        {to ? (
          <Link to={to} className="hover:text-foreground underline underline-offset-4">
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className="text-title">{value}</dd>
      {note && <dd className="text-muted-foreground text-caption">{note}</dd>}
    </div>
  )
}
