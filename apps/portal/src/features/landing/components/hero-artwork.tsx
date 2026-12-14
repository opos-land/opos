import heroLeft from '../assets/hero-left.webp'
import heroRight from '../assets/hero-right.webp'

/** An artwork of the hero: its address, as an import gives it, and the author its licence credits. */
export type ArtworkImage = { src: string; author: string }

/** The artwork at the sides of the home page's hero. */
export type Artwork = { left?: ArtworkImage; right?: ArtworkImage }

/**
 * The hero's artwork: licensed stock from Magnific under its free licence, which asks for the
 * author's credit, carried by the head of the portal's document (index.html), and keeps the files
 * out of the repository's own licence (NOTICE.md;
 * docs/adr/0106-keep-generative-models-out-of-the-public-image-not-out-of-the-design-work.md).
 * Each is cut to its place at twice its size; the right one is mirrored, so that its figure
 * stands away from the words it fades towards.
 */
export const HERO_ARTWORK: Artwork = {
  left: { src: heroLeft, author: 'liuzishan' },
  right: { src: heroRight, author: 'liuzishan' },
}

/**
 * The artwork at each side of the home page's hero, as the designer's brief stands it: behind
 * the column, from the window's edge, fading into the paper towards the words. It is as tall as
 * the hero: a taller one, as larger text makes it, stretches it to its foot, and a shorter one,
 * such as an account's, crops it rather than lays it over what follows. The artwork is decoration alone, and a window too narrow to leave it room beside the
 * column shows none of it.
 */
export function HeroArtwork({ artwork }: { artwork: Artwork }) {
  if (!artwork.left && !artwork.right) return null
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 hidden overflow-hidden xl:block"
    >
      {artwork.left && (
        <>
          <img
            src={artwork.left.src}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute top-0 left-0 h-full min-h-76.75 w-93.25 object-cover"
          />
          <div
            data-slot="artwork-fade"
            className="artwork-fade-left absolute top-0 left-0 h-full w-111.5"
          />
        </>
      )}
      {artwork.right && (
        <>
          <img
            src={artwork.right.src}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute top-0 -right-9.75 h-full min-h-77 w-106 object-cover"
          />
          <div
            data-slot="artwork-fade"
            className="artwork-fade-right absolute top-0 right-0 h-full w-111.5"
          />
        </>
      )}
    </div>
  )
}
