import { type LinkPreview, type LinkPreviewPage, type UploadedFile } from '@opos/contract'
import { type Api } from '../../../shared/lib/api'

// The routes of the previews of shared links (docs/specs/0024-link-previews.md): one set a page,
// the convention's behind branding, an edition's page's behind the edition page, its shop's behind
// the tickets.

/** What a page's preview is read and written with, alike for the three pages. */
export interface LinkPreviewRoutes {
  query: { queryKey: readonly unknown[]; queryFn: () => Promise<LinkPreview> }
  set: (description: string | null) => Promise<LinkPreview>
  putImage: (file: UploadedFile) => Promise<LinkPreview>
  removeImage: () => Promise<unknown>
}

export function linkPreviewRoutes(
  api: Api,
  page: LinkPreviewPage,
  editionId = '',
): LinkPreviewRoutes {
  if (page === 'convention') {
    const routes = api.linkPreviews.convention
    return {
      query: { queryKey: routes.get.queryKey(), queryFn: () => routes.get.call() },
      set: (description) => routes.set.call({ body: { description } }),
      putImage: (file) => routes.putImage.call({ body: { file } }),
      removeImage: () => routes.removeImage.call(),
    }
  }
  const params = { editionId }
  const routes = page === 'edition' ? api.linkPreviews.edition : api.linkPreviews.shop
  return {
    query: {
      queryKey: routes.get.queryKey({ input: { params } }),
      queryFn: () => routes.get.call({ params }),
    },
    set: (description) => routes.set.call({ params, body: { description } }),
    putImage: (file) => routes.putImage.call({ params, body: { file } }),
    removeImage: () => routes.removeImage.call({ params }),
  }
}

/** A picture of an edition's page or its shop, read with the member's session. */
export const linkPreviewFileOptions = (
  api: Api,
  at: 'edition' | 'shop',
  editionId: string,
  fileId: string,
) => {
  const input = { params: { editionId, fileId, variant: 'large' } }
  return at === 'shop'
    ? api.linkPreviews.shop.file.queryOptions({ input })
    : api.linkPreviews.edition.file.queryOptions({ input })
}

/** Every query of the previews: a page's change changes what the others show in its place. */
export const linkPreviewsKey = (api: Api) => api.linkPreviews.key()
