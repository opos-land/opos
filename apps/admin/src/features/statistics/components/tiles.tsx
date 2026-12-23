import { type ReactNode } from 'react'
import { Link } from 'react-router'
import { Blocks, Skeleton } from '../../../shared/ui'

/** The grid of a group, shared with its wait, so that the numbers come in where the blocks stood. */
const TILES_CLASSES = 'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3'

/** Numbers side by side, each with what it counts over it: one group a section. */
export function Tiles({ children }: { children: ReactNode }) {
  return <dl className={TILES_CLASSES}>{children}</dl>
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
          <Link to={to} className="text-primary underline">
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

/** A group while its numbers are asked for: a tile for each of `notes`, which says if one is under it. */
export function TilesSkeleton({ notes }: { notes: readonly boolean[] }) {
  return (
    <Blocks className={TILES_CLASSES}>
      {notes.map((note, tile) => (
        <div key={tile} className="flex flex-col gap-1">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-9 w-16" />
          {note && <Skeleton className="h-4 w-28" />}
        </div>
      ))}
    </Blocks>
  )
}
