import { type PreviewEdition } from '@opos/contract'
import { useQuery } from '@tanstack/react-query'
import { useSession } from '../../../shared/lib/session-store'
import { membershipsOptions, previewEditionsOptions } from '../api/preview'

/** The editions of a convention the signed-in account sees before they are public. */
export interface PreviewEditions {
  /**
   * Whether it is known which they are: not while the session, the account's memberships or the
   * convention's answer are on their way. A page says an edition is not there only once it is.
   */
  settled: boolean
  editions: PreviewEdition[]
}

/**
 * The editions of the convention the account sees, published or not, each with the parts of it
 * the account reads (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, W1-W4). Asked
 * of the convention only for a member of its team, so that a visitor and an account outside the
 * team make no request more than before; whatever cannot be read leaves the account a visitor.
 */
export function usePreviewEditions(tenantSlug: string): PreviewEditions {
  const known = useSession((state) => state.status !== 'loading')
  const signedIn = useSession((state) => state.account !== null)
  const memberships = useQuery({ ...membershipsOptions(), enabled: signedIn })
  const member =
    memberships.data?.some(({ tenant }) => tenant.slug === tenantSlug && !tenant.suspended) === true
  const seen = useQuery({ ...previewEditionsOptions(tenantSlug), enabled: member })
  return {
    settled: known && (!signedIn || !memberships.isPending) && (!member || !seen.isPending),
    editions: seen.data ?? [],
  }
}

/** One edition of the convention the account sees, by its slug; undefined for any other. */
export function usePreviewEdition(tenantSlug: string, editionSlug: string) {
  const { settled, editions } = usePreviewEditions(tenantSlug)
  return { settled, edition: editions.find((edition) => edition.slug === editionSlug) }
}
