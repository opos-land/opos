import { type Partner } from '@opos/contract'

/**
 * The place to send when `id` moves up or down among the partners of its size, which is where the
 * edition’s page shows it (docs/specs/0018-edition-partners.md, N2): that of the partner of the
 * same size before or after it in the list, which the API answers largest first and then in their
 * places. Null when there is none to pass.
 */
export function placeAmongSize(
  listed: readonly Partner[],
  id: string,
  direction: 'up' | 'down',
): number | null {
  const partner = listed.find((entry) => entry.id === id)
  if (!partner) return null
  const sameSize = listed.filter((entry) => entry.size === partner.size)
  const index = sameSize.indexOf(partner)
  const neighbour = sameSize[direction === 'up' ? index - 1 : index + 1]
  return neighbour?.position ?? null
}
