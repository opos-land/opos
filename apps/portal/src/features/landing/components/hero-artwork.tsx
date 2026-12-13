import { Trans } from '@lingui/react/macro'
import { cn } from 'cn'
import { linkClass } from '../../../shared/ui'
import heroLeft from '../assets/hero-left.webp'
import heroRight from '../assets/hero-right.webp'

/** An artwork of the hero: its address, as an import gives it, and the author its licence credits. */
export type ArtworkImage = { src: string; author: string }

/** The artwork at the sides of the home page's hero. */
export type Artwork = { left?: ArtworkImage; right?: ArtworkImage }

/**
 * The hero's artwork: licensed stock from Magnific under its free licence, which asks for the
 * author's credit beside it and keeps the files out of the repository's own licence (NOTICE.md;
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
 * the column, from the window's edge, fading into the paper towards the words, each with the credit
 * its licence asks for at its own lower corner. It is as tall as the hero, so that a shorter hero,
 * such as an account's, crops it rather than lays it over what follows. The artwork is decoration
 * alone, and a window too narrow to leave it room beside the column shows neither it nor its
 * credit.
 */
export function HeroArtwork({ artwork }: { artwork: Artwork }) {
  if (!artwork.left && !artwork.right) return null
  return (
    <>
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
              src={artwork.right.src}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute top-0 -right-9.75 h-77 w-106 object-cover"
            />
            <div
              data-slot="artwork-fade"
              className="artwork-fade-right absolute top-0 right-0 h-70.5 w-111.5"
            />
          </>
        )}
      </div>
      {artwork.left && <ArtworkCredit side="left" author={artwork.left.author} />}
      {artwork.right && <ArtworkCredit side="right" author={artwork.right.author} />}
    </>
  )
}

/** The credit of one artwork, in the words the free licence of Magnific asks for, beside it. */
function ArtworkCredit({ side, author }: { side: 'left' | 'right'; author: string }) {
  return (
    <p
      data-slot="artwork-credit"
      data-side={side}
      className={cn(
        'bg-background/85 text-muted-foreground absolute bottom-1 hidden rounded-sm px-1.5 py-0.5 text-caption xl:block',
        side === 'left' ? 'left-3' : 'right-3',
      )}
    >
      <a href="https://www.magnific.com" className={linkClass} target="_blank" rel="noreferrer">
        <Trans comment="The credit the licence of Magnific asks for: keep it in English, word for word">
          designed by {author} - Magnific.com
        </Trans>
      </a>
    </p>
  )
}
