import { type QueryObserverResult, useQueries } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useMemo } from 'react'
import { type PictureFile, type PictureKind, pictureOptions } from '../api/preview'

/**
 * Where the pictures of the page are read, inside a picture source: through the routes of the
 * edition's orgs with the session, or by a source that reads them itself.
 */
export type PictureSourceValue =
  | { tenantSlug: string; editionId: string }
  | {
      /** What the bytes are kept under, beside the file's own name. */
      scope: readonly unknown[]
      read: (kind: PictureKind, file: PictureFile) => Promise<{ body: Blob }>
    }

/**
 * Where the pictures of the page are read: nowhere but their public URLs while it is
 * missing; with the session, through the routes of the edition's orgs, inside it. A page puts it
 * around an unpublished edition, whose pictures are its orgs' alone
 * (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, P4). The holder of a shop's
 * verification link has a source that reads them with its token, which no address carries
 * (docs/specs/0030-shop-verification-link.md, V7).
 */
const PictureSourceContext = createContext<PictureSourceValue | null>(null)

export const PictureSource = PictureSourceContext.Provider

/** The query that reads one picture through the source. */
const optionsOf = (source: PictureSourceValue, kind: PictureKind, file: PictureFile) =>
  'read' in source
    ? {
        queryKey: [...source.scope, 'picture', kind, file.fileId, file.variant],
        queryFn: () => source.read(kind, file),
      }
    : pictureOptions[kind](source.tenantSlug, source.editionId, file)

/** The bytes each query read; kept the same while they are, so the copies are made once. */
const bodiesOf = (results: QueryObserverResult<{ body: Blob }>[]) =>
  results.map((result) => result.data?.body)

/** The copies about to be given back, each with its timer. */
const leaving = new Map<string, ReturnType<typeof setTimeout>>()

/** A copy the page shows again before its time is up stays. */
function keep(url: string) {
  clearTimeout(leaving.get(url))
  leaving.delete(url)
}

/**
 * A copy the page no longer shows is given back a moment later, unless the page shows it again
 * first: StrictMode mounts an effect twice, and keeps the copies made for the first mount.
 */
function giveBack(url: string) {
  leaving.set(
    url,
    setTimeout(() => {
      leaving.delete(url)
      URL.revokeObjectURL(url)
    }, 0),
  )
}

/**
 * The URLs of `files` for the page's images: their public ones, or under a picture source the
 * browser's own copies of the bytes read with the session, undefined until each is read. A copy
 * is given back once the page no longer shows it, and never while it does.
 */
export function usePictureUrls<File extends PictureFile>(
  kind: PictureKind,
  files: readonly File[],
  publicUrl: (file: File) => string,
): (string | undefined)[] {
  const source = useContext(PictureSourceContext)
  const bodies = useQueries({
    queries: source
      ? files.map((file) => ({
          ...optionsOf(source, kind, file),
          // A file never changes: its identifier names the same bytes for as long as it is there.
          staleTime: Infinity,
        }))
      : [],
    combine: bodiesOf,
  })
  const copies = useMemo(
    () => bodies.map((body) => (body ? URL.createObjectURL(body) : undefined)),
    [bodies],
  )
  useEffect(() => {
    for (const copy of copies) if (copy) keep(copy)
    return () => {
      for (const copy of copies) if (copy) giveBack(copy)
    }
  }, [copies])
  return source ? copies : files.map(publicUrl)
}
