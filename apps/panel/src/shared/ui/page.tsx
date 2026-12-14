import { type ReactNode, useId } from 'react'

/** The height of the bar above a signed-in page, shared by the frame and its picture while it waits. */
export const FRAME_BAR_CLASSES = 'h-16 shrink-0'

/** The spacing of the body of a signed-in page, shared by the frame and its picture while it waits. */
export const FRAME_BODY_CLASSES = 'flex flex-col gap-4 p-4 pt-0'

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {description && <p className="text-muted-foreground text-body">{description}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </header>
  )
}

/**
 * A titled block of a page, drawn as an index card: its title stands on the tab, and the card
 * under the tab holds the rest.
 */
export function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="mb-6 flex flex-col">
      <h2 id={headingId} data-slot="index-tab" className="index-tab">
        {title}
      </h2>
      <div
        data-slot="index-card"
        className="index-card flex min-w-0 flex-col gap-4 overflow-hidden p-4 text-body"
      >
        {children}
      </div>
    </section>
  )
}
