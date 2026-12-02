/** A request of a page, as the boundary fixture records it when the page makes it. */
export interface PageRequest {
  url: string
  /** The origin of the frame that made the request, null when that frame has none (`about:blank`). */
  frameOrigin: string | null
  navigation: boolean
}

/**
 * The requests of a page that leave the boundary. A request is inside when it goes
 * to the API, or to the origin of the frame that made it; a navigation may also go to the panel or
 * the portal, since a scenario moves between them and the API's redirects land there. The tiles of
 * the maps are inside for the portal, the panel and their maps' workers, whose requests have no
 * frame (docs/adr/0129-draw-the-maps-of-the-portal-and-the-panel-on-openfreemaps-tiles.md). Only a URL
 * that goes out over the network counts, so `data:`, `blob:` and `about:` do not.
 */
export function requestsOutside(
  requests: PageRequest[],
  {
    api,
    applications,
    maps,
  }: { api: string; applications: string[]; maps?: { tiles: string; applications: string[] } },
) {
  return requests
    .filter(({ url, frameOrigin, navigation }) => {
      const { protocol, origin } = new URL(url)
      if (!/^https?:$/.test(protocol) || origin === api) return false
      if (maps && origin === maps.tiles) {
        return !(frameOrigin === null || maps.applications.includes(frameOrigin))
      }
      return !(origin === frameOrigin || (navigation && applications.includes(origin)))
    })
    .map(({ url }) => url)
}
