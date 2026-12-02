/**
 * The liked items that have not ended, the soonest first: what the home page names as the next
 * in an account's schedule.
 */
export function nextItems<T extends { startsAt: string; endsAt: string }>(
  items: T[],
  now: Date,
  limit = 3,
) {
  return items
    .filter((item) => new Date(item.endsAt) > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, limit)
}

/** What names an edition across conventions: its convention's slug and its own. */
export const editionKey = (tenantSlug: string, editionSlug: string) =>
  `${tenantSlug}/${editionSlug}`

/** How many liked items each edition holds, by `editionKey`. */
export function itemsByEdition(items: { edition: { slug: string }; tenant: { slug: string } }[]) {
  const counts = new Map<string, number>()
  for (const item of items) {
    const key = editionKey(item.tenant.slug, item.edition.slug)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}
