/** The artwork at the sides of the home page's hero: the address of each, as an import gives it. */
export type Artwork = { left?: string; right?: string }

/**
 * The designer's artwork for the hero, imported from this feature's `assets/` once it is here,
 * under a licence (docs/adr/0106-keep-generative-models-out-of-the-public-image-not-out-of-the-design-work.md).
 * No other image stands in for it: until then the hero is its words alone.
 */
export const HERO_ARTWORK: Artwork = {}

/**
 * The artwork at each side of the home page's hero, as the designer's brief stands it: behind
 * the column, from the window's edge, fading into the paper towards the words. It is decoration
 * alone, and a window too narrow to leave it room beside the column shows none.
 */
export function HeroArtwork({ artwork }: { artwork: Artwork }) {
  if (!artwork.left && !artwork.right) return null
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 hidden h-70 overflow-hidden xl:block"
    >
      {artwork.left && (
        <>
          <img
            src={artwork.left}
            alt=""
            className="absolute top-0 left-0 h-76.75 w-93.25 object-cover"
          />
          <div
            data-slot="artwork-fade"
            className="artwork-fade-left absolute top-0 left-0 h-70.5 w-111.5"
          />
        </>
      )}
      {artwork.right && (
        <>
          <img
            src={artwork.right}
            alt=""
            className="absolute top-0 -right-9.75 h-77 w-106 object-cover"
          />
          <div
            data-slot="artwork-fade"
            className="artwork-fade-right absolute top-0 right-0 h-70.5 w-111.5"
          />
        </>
      )}
    </div>
  )
}
