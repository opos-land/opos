import { accountApi, tenantApi } from '../../../shared/lib/api'

// What the orgs of an edition read of it before it is public
// (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md): routes of the convention, read
// with the account's own session, each part under the permission that holds it in the panel.

/** The account's places in the teams of conventions: whether it is in this one's at all. */
export const membershipsOptions = () => accountApi.me.memberships.queryOptions()

/** The editions of the convention the account sees, published or not. */
export const previewEditionsOptions = (slug: string) =>
  tenantApi(slug).preview.editions.queryOptions()

/** The partners an edition's page shows, the edition published or not. */
export const previewPartnersOptions = (slug: string, editionId: string) =>
  tenantApi(slug).preview.partners.queryOptions({ input: { params: { editionId } } })

/** The questions an edition's page shows, the edition published or not. */
export const previewQuestionsOptions = (slug: string, editionId: string) =>
  tenantApi(slug).preview.questions.queryOptions({ input: { params: { editionId } } })

/** The way to an edition's venue, the edition published or not. */
export const previewGettingThereOptions = (slug: string, editionId: string) =>
  tenantApi(slug).preview.gettingThere.queryOptions({ input: { params: { editionId } } })

/**
 * The offer of an edition's shop with its catalog, the shop open or not, at the moment `at` names
 * or, without it, at the first one from now at which a ticket type is on sale
 * (docs/adr/0163-preview-a-shop-at-a-moment-its-orgs-choose.md).
 */
export const previewOfferOptions = (slug: string, editionId: string, at?: string) =>
  tenantApi(slug).preview.shop.queryOptions({
    input: { params: { editionId }, query: at === undefined ? {} : { at } },
  })

/** A picture an unpublished edition's page or checkout shows, as its orgs read it in the panel. */
export interface PictureFile {
  fileId: string
  variant: string
}

/** Where each kind of picture is read by the edition's orgs. */
export const pictureOptions = {
  merchandise: (slug: string, editionId: string, { fileId, variant }: PictureFile) =>
    tenantApi(slug).catalog.merchandise.file.queryOptions({
      input: { params: { editionId, fileId, variant } },
    }),
  'add-on': (slug: string, editionId: string, { fileId, variant }: PictureFile) =>
    tenantApi(slug).catalog.addOns.file.queryOptions({
      input: { params: { editionId, fileId, variant } },
    }),
  partner: (slug: string, editionId: string, { fileId, variant }: PictureFile) =>
    tenantApi(slug).partners.partners.file.queryOptions({
      input: { params: { editionId, fileId, variant } },
    }),
}

export type PictureKind = keyof typeof pictureOptions
