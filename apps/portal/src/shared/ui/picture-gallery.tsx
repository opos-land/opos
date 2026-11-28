import { useLingui } from '@lingui/react/macro'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState } from 'react'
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

/**
 * The pictures of one thing, small in the page, each a button that opens it large in a modal.
 * With more than one, the modal turns from one to the next and back, round, by its buttons, the
 * arrow keys or a swipe, and says which one it shows.
 */
export function PictureGallery({
  name,
  pictures,
  height = 120,
}: {
  /** What the pictures show: the name of the modal and of every picture. */
  name: string
  pictures: readonly GalleryPicture[]
  /** The height of a small picture in the page, in pixels. */
  height?: number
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

  return (
    <>
      <ul className="flex flex-wrap gap-2">
        {pictures.map((picture, index) => (
          <li key={picture.small}>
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
              className="focus-visible:ring-ring/50 block cursor-zoom-in overflow-hidden rounded-[0.625rem] outline-none focus-visible:ring-3"
            >
              <img
                src={picture.small}
                alt=""
                width={Math.round((picture.width / picture.height) * height)}
                height={height}
                loading="lazy"
                className="bg-secondary w-auto transition-transform duration-200 ease-out hover:scale-[1.03] motion-reduce:transition-none"
                style={{ height }}
              />
            </button>
          </li>
        ))}
      </ul>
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
