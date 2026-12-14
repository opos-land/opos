import { useLingui } from '@lingui/react/macro'
import { cn } from 'cn'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'
import { Button } from './button'
import { Dialog, DialogContent, DialogTitle } from './dialog'

export interface GalleryPicture {
  /** The address of the picture as it stands in the page. */
  small: string
  /** The address of the picture as the modal shows it. */
  large: string
  width: number
  height: number
}

/** How far a finger moves sideways before it turns to another picture. */
const SWIPE = 40

/** The height of a picture in a row, in pixels. */
const ROW = 160

/** The height of a small picture under a featured one, in pixels. */
const UNDER_FEATURED = 72

/**
 * The pictures of one thing in the page, each a button that opens it large in a modal: in a row,
 * small, or featured, the first across its column and the others small under it. With more than
 * one, the modal turns from one to the next and back, round, by its buttons, the arrow keys or a
 * swipe, and says which one it shows.
 */
export function PictureGallery({
  name,
  pictures,
  layout = 'row',
}: {
  /** What the pictures show: the name of the modal and of every picture. */
  name: string
  pictures: readonly GalleryPicture[]
  layout?: 'row' | 'featured'
}) {
  const { t } = useLingui()
  // Whether the modal is open, and which picture it shows: kept apart, so that the picture stays
  // while the modal plays its way out and the modal leaves whole.
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const touch = useRef<number | null>(null)
  const count = pictures.length
  const many = count > 1
  const turn = (by: number) => setAt((from) => (from + by + count) % count)
  const which = (n: number) => t`${n} of ${count}`
  const shown = pictures[Math.min(at, count - 1)]

  /** The button that opens a picture, around the picture as the page shows it. */
  const opener = (index: number, image: ReactNode, className?: string) => (
    <button
      type="button"
      aria-label={
        many
          ? t`Enlarge the picture of ${name}, ${which(index + 1)}`
          : t`Enlarge the picture of ${name}`
      }
      onClick={() => {
        setAt(index)
        setOpen(true)
      }}
      className={cn(
        'focus-visible:ring-ring/50 block cursor-zoom-in overflow-hidden rounded-[0.625rem] outline-none focus-visible:ring-3',
        className,
      )}
    >
      {image}
    </button>
  )
  /** A picture small, at a height, its box in its proportions but no wider than its column. */
  const small = (picture: GalleryPicture, index: number, tall: number) => (
    <li key={picture.small}>
      {opener(
        index,
        <img
          src={picture.small}
          alt=""
          width={Math.round((picture.width / picture.height) * tall)}
          height={tall}
          loading="lazy"
          className="bg-secondary w-auto max-w-full object-cover transition-transform duration-200 ease-out hover:scale-[1.03] motion-reduce:transition-none"
          style={{ height: tall }}
        />,
      )}
    </li>
  )
  const [lead, ...rest] = pictures

  return (
    <>
      {layout === 'featured' && lead ? (
        <div className="flex flex-col gap-2">
          {opener(
            0,
            <img
              src={lead.small}
              alt=""
              width={lead.width}
              height={lead.height}
              loading="lazy"
              className="bg-secondary h-auto max-h-72 w-full object-contain"
            />,
            'w-full',
          )}
          {rest.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {rest.map((picture, index) => small(picture, index + 1, UNDER_FEATURED))}
            </ul>
          )}
        </div>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {pictures.map((picture, index) => small(picture, index, ROW))}
        </ul>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="gap-3 p-3 sm:max-w-3xl sm:p-4"
          onKeyDown={(event) => {
            if (!many) return
            if (event.key === 'ArrowRight') turn(1)
            if (event.key === 'ArrowLeft') turn(-1)
          }}
          onTouchStart={(event) => (touch.current = event.touches[0]?.clientX ?? null)}
          onTouchEnd={(event) => {
            const start = touch.current
            const end = event.changedTouches[0]?.clientX
            touch.current = null
            if (!many || start === null || end === undefined) return
            if (end - start <= -SWIPE) turn(1)
            if (end - start >= SWIPE) turn(-1)
          }}
        >
          <DialogTitle className="pr-10 text-base font-bold">{name}</DialogTitle>
          {shown && (
            <img
              src={shown.large}
              alt={many ? t`${name}, ${which(at + 1)}` : name}
              width={shown.width}
              height={shown.height}
              className="bg-secondary max-h-[70vh] w-full rounded-[0.625rem] object-contain"
            />
          )}
          {many && (
            <div className="flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t`Previous picture`}
                onClick={() => turn(-1)}
              >
                <ChevronLeft />
              </Button>
              <p aria-live="polite" className="text-muted-foreground font-semibold tabular-nums">
                {which(at + 1)}
              </p>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t`Next picture`}
                onClick={() => turn(1)}
              >
                <ChevronRight />
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
