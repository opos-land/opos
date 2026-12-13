import { useQuery } from '@tanstack/react-query'
import { useSession } from '../../../shared/lib/session-store'
import { membershipsOptions } from '../api/preview'

/**
 * Whether the signed-in account is in the team of any convention, as a head or an org: the panel
 * has something for it, and the portal's header leads there. False until that is known, so the
 * link never shows and goes; a visitor is asked about nothing.
 */
export function useOrganizer(): boolean {
  const signedIn = useSession((state) => state.account !== null)
  const memberships = useQuery({ ...membershipsOptions(), enabled: signedIn })
  return signedIn && (memberships.data?.length ?? 0) > 0
}
