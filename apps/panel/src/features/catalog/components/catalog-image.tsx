import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { cn } from 'cn'
import { Skeleton } from '../../../shared/ui'

/** A file of the catalog as a route of the edition's orgs answers it. */
interface FileOptions {
  queryKey: readonly unknown[]
  queryFn?: unknown
}

/**
 * An image of the edition's catalog in its small size, read by `file`. The file is read with the
 * member's session, since a hidden row's image is for the edition's orgs alone, and shown from the
 * browser's own copy of it. Its place is held by its proportions until it loads. `className`
 * gives its size, 8rem wide unless told.
 */
export function CatalogImage<Options extends FileOptions>({
  file: options,
  width,
  height,
  alt,
  className = 'w-32',
}: {
  file: Options
  width: number
  height: number
  alt: string
  className?: string
}) {
  const file = useQuery({
    ...(options as unknown as Parameters<typeof useQuery<{ body: Blob }>>[0]),
    // A file never changes: its identifier names the same bytes for as long as it is there.
    staleTime: Infinity,
  })
  const body = file.data?.body
  // The browser's own address of the bytes just read, given back once another takes its place.
  const url = useMemo(() => (body ? URL.createObjectURL(body) : undefined), [body])
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )

  const box = { aspectRatio: `${width} / ${height}` }
  if (!url) return <Skeleton role="img" aria-label={alt} className={className} style={box} />
  return <img src={url} alt={alt} className={cn('rounded-md border', className)} style={box} />
}
