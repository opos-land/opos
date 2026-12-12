import { cn } from 'cn'
import { type ReactNode } from 'react'

// The parts of an edition's page the API holds nothing for yet: each holds the place of what will
// stand there, drawn as a placeholder and marked `data-placeholder`, until the API says it.

/** A place kept for words the API does not hold yet: what will stand there, on a dashed outline. */
export function Placeholder({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      data-placeholder=""
      className={cn(
        'border-input text-muted-foreground rounded-lg border border-dashed px-4 py-3 text-body',
        className,
      )}
    >
      {children}
    </p>
  )
}
