import { type Api } from '../../../shared/lib/api'

// The routes of an edition's map (docs/specs/0021-edition-map.md).

export const setVenueOptions = (api: Api) => api.venue.set.mutationOptions()

/** Every query of the editions, which a change of the venue makes stale. */
export const editionsKey = (api: Api) => api.editions.key()

export const travelOptionsOptions = (api: Api, editionId: string) =>
  api.travelOptions.list.queryOptions({ input: { params: { editionId } } })

export const createTravelOptionOptions = (api: Api) => api.travelOptions.create.mutationOptions()

export const updateTravelOptionOptions = (api: Api) => api.travelOptions.update.mutationOptions()

export const removeTravelOptionOptions = (api: Api) => api.travelOptions.remove.mutationOptions()

/** Every query of the travel options, which each of their writes makes stale. */
export const travelOptionsKey = (api: Api) => api.travelOptions.key()

export const spotsOptions = (api: Api, editionId: string) =>
  api.spots.list.queryOptions({ input: { params: { editionId } } })

export const createSpotOptions = (api: Api) => api.spots.create.mutationOptions()

export const updateSpotOptions = (api: Api) => api.spots.update.mutationOptions()

export const removeSpotOptions = (api: Api) => api.spots.remove.mutationOptions()

/** Every query of the spots, which each of their writes makes stale. */
export const spotsKey = (api: Api) => api.spots.key()
