import { type ReactNode, useId } from 'react'

/**
 * A part of an edition's page that holds a row of index cards: its heading and a line of what it
 * holds above them, at its own address on the page. A part that is one card is a `Section`.
 */
export function EditionBlock({
  id,
  title,
  lead,
  children,
}: {
  id?: string
  title: ReactNode
  lead?: ReactNode
  children: ReactNode
}) {
  const headingId = useId()
  return (
    <section id={id} aria-labelledby={headingId} className="flex scroll-mt-6 flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2
          id={headingId}
          className="text-[1.625rem] leading-tight font-extrabold tracking-tight lg:text-3xl"
        >
          {title}
        </h2>
        {lead && <p className="text-muted-foreground max-w-2xl">{lead}</p>}
      </div>
      {children}
    </section>
  )
}
