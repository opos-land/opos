import { type Point } from '@opos/contract'

/** How far from the venue a mark stands in the map's first view: a walk of ten minutes or so. */
export const NEAR_METRES = 800

const EARTH_METRES = 6_371_000

/** The ground between two points, in metres. */
export function metresApart(a: Point, b: Point): number {
  const radians = Math.PI / 180
  const north = (b.latitude - a.latitude) * radians
  const east = (b.longitude - a.longitude) * radians
  const along =
    Math.sin(north / 2) ** 2 +
    Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) * Math.sin(east / 2) ** 2
  return 2 * EARTH_METRES * Math.asin(Math.min(1, Math.sqrt(along)))
}

/**
 * The points the map's first view holds, in the order of the marks: the venue and what stands a
 * short walk from it, so that a far station does not shrink the streets around the venue. A mark
 * left out is a press away, in the lists beside the map. Without a venue the view holds every mark.
 */
export function startingPoints(marks: { shape: string; point: Point }[]): Point[] {
  const venue = marks.find((mark) => mark.shape === 'venue')
  if (!venue) return marks.map((mark) => mark.point)
  return marks
    .filter((mark) => mark === venue || metresApart(venue.point, mark.point) <= NEAR_METRES)
    .map((mark) => mark.point)
}
