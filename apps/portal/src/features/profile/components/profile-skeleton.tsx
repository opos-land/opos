import { Blocks, Skeleton, TextSkeleton } from '../../../shared/ui'

/** A profile's page while it is read: the avatar, a line for the city and what the profile holds. */
export function ProfileSkeleton() {
  return (
    <>
      <Blocks className="flex flex-col gap-4">
        <Skeleton data-slot="skeleton-avatar" className="size-32 rounded-full" />
        <Skeleton data-slot="skeleton-name" className="h-5 w-40" />
      </Blocks>
      <TextSkeleton />
    </>
  )
}
