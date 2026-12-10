import { cn } from 'cn'

/** The look of a block, for one that must be another element than a `div`. */
const SKELETON_CLASSES = 'animate-pulse rounded-md bg-muted motion-reduce:animate-none'

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="skeleton" className={cn(SKELETON_CLASSES, className)} {...props} />
}

export { Skeleton, SKELETON_CLASSES }
