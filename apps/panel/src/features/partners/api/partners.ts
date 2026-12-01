import { type PartnerSize } from '@opos/contract'
import { type Api } from '../../../shared/lib/api'

// The routes of an edition’s partners (docs/specs/0018-edition-partners.md).

export const partnerSectionsOptions = (api: Api, editionId: string) =>
  api.partners.sections.list.queryOptions({ input: { params: { editionId } } })

export const createPartnerSectionOptions = (api: Api) =>
  api.partners.sections.create.mutationOptions()

export const updatePartnerSectionOptions = (api: Api) =>
  api.partners.sections.update.mutationOptions()

export const removePartnerSectionOptions = (api: Api) =>
  api.partners.sections.remove.mutationOptions()

export const createPartnerOptions = (api: Api) => api.partners.partners.create.mutationOptions()

export const updatePartnerOptions = (api: Api) => api.partners.partners.update.mutationOptions()

export const removePartnerOptions = (api: Api) => api.partners.partners.remove.mutationOptions()

export const putPartnerLogoOptions = (api: Api) => api.partners.partners.putLogo.mutationOptions()

export const removePartnerLogoOptions = (api: Api) =>
  api.partners.partners.removeLogo.mutationOptions()

/** A logo of one of the edition’s partners, read with the member's session. */
export const partnerFileOptions = (
  api: Api,
  editionId: string,
  fileId: string,
  variant: PartnerSize,
) => api.partners.partners.file.queryOptions({ input: { params: { editionId, fileId, variant } } })

/** Every query of the partners, which each of their writes makes stale. */
export const partnersKey = (api: Api) => api.partners.key()
