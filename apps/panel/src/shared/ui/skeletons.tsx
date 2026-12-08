import { cn } from 'cn'
import type { ReactNode } from 'react'
import { Blocks, Loading, TextSkeleton } from './loading'
import { FRAME_BAR_CLASSES, FRAME_BODY_CLASSES, PageHeader } from './page'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuSkeleton,
} from './sidebar'
import { Skeleton } from './skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table'

/** Widths of the lines that picture text, in a fixed cycle so that a screen looks the same twice. */
const LINE_WIDTHS = ['w-3/4', 'w-1/2', 'w-2/3', 'w-5/6', 'w-2/5']

export function TableSkeleton({ columns, rows = 5 }: { columns: number; rows?: number }) {
  return (
    <Blocks>
      <Table data-slot="skeleton-table">
        <TableHeader>
          <TableRow>
            {Array.from({ length: columns }, (_, column) => (
              <TableHead key={column}>
                <Skeleton className="h-4 w-20" />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rows }, (_, row) => (
            <TableRow key={row}>
              {Array.from({ length: columns }, (_, column) => (
                <TableCell key={column}>
                  <Skeleton
                    className={cn('h-4', LINE_WIDTHS[(row + column) % LINE_WIDTHS.length])}
                  />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Blocks>
  )
}

export function FormSkeleton({ fields = 4, action = true }: { fields?: number; action?: boolean }) {
  return (
    <Blocks>
      <div data-slot="skeleton-form" className="flex max-w-lg flex-col gap-4">
        {Array.from({ length: fields }, (_, field) => (
          <div key={field} data-slot="skeleton-field" className="flex w-full flex-col gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8.5 w-full" />
          </div>
        ))}
        {action && <Skeleton data-slot="skeleton-action" className="h-8.5 w-28" />}
      </div>
    </Blocks>
  )
}

export function TilesSkeleton({ count = 3 }: { count?: number }) {
  return (
    <Blocks>
      <div data-slot="skeleton-tiles" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: count }, (_, tile) => (
          <Skeleton key={tile} className="h-24 w-full" />
        ))}
      </div>
    </Blocks>
  )
}

export function ChartSkeleton() {
  return (
    <Blocks>
      <Skeleton data-slot="skeleton-chart" className="h-64 w-full rounded-xl" />
    </Blocks>
  )
}

/**
 * A page while its data is asked for. A known title stays a real heading, outside the status and
 * the hidden blocks; one that comes with the data is a block.
 */
export function PageSkeleton({
  title,
  description = false,
  children,
}: {
  title?: ReactNode
  description?: boolean
  children?: ReactNode
}) {
  return (
    <Loading>
      {title ? (
        <PageHeader title={title} />
      ) : (
        <Blocks className="mb-6 flex flex-col gap-2">
          <Skeleton data-slot="skeleton-heading" className="h-8 w-64" />
          {description && <Skeleton className="h-4 w-96 max-w-full" />}
        </Blocks>
      )}
      {title && description && <DescriptionSkeleton />}
      {children}
    </Loading>
  )
}

/**
 * The description of a `PageHeader` with a known title, while the description comes with the
 * data: a block in its line, right under the header.
 */
export function DescriptionSkeleton() {
  return (
    <Blocks className="-mt-4 mb-6">
      <Skeleton className="h-4 w-96 max-w-full" />
    </Blocks>
  )
}

/**
 * The picture of an area's menu in the sidebar, laid out as the menu itself: the label row, then
 * five items with an icon. It stands inside `Blocks`, which hide it.
 */
export function MenuSkeleton() {
  return (
    <SidebarGroup data-slot="skeleton-menu">
      <SidebarGroupLabel>
        <Skeleton className="h-3 w-24" />
      </SidebarGroupLabel>
      <SidebarMenu>
        {Array.from({ length: 5 }, (_, item) => (
          <SidebarMenuItem key={item}>
            <SidebarMenuSkeleton showIcon />
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  )
}

/** The frame of a signed-in page as a still picture, for the wait before the frame can be built. */
export function ShellSkeleton() {
  return (
    <Loading>
      <Blocks className="flex min-h-svh w-full">
        <div
          data-slot="skeleton-sidebar"
          className="bg-sidebar hidden w-64 shrink-0 flex-col border-r md:flex"
        >
          <SidebarHeader>
            <Skeleton className="h-12 w-full" />
          </SidebarHeader>
          <MenuSkeleton />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div data-slot="skeleton-bar" className={FRAME_BAR_CLASSES} />
          <div data-slot="skeleton-body" className={FRAME_BODY_CLASSES}>
            <Skeleton className="h-8 w-64" />
            <TextSkeleton />
          </div>
        </div>
      </Blocks>
    </Loading>
  )
}
