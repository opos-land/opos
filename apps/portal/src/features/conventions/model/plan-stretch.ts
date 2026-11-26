/** Where an item of a day stands on the stretch of the plan, or `null` outside it. */
export type PlanStretch = 'from' | 'through' | 'to' | null

/**
 * The stretch of a day's plan over its items, in their order: from the first liked item to the
 * last, through everything between. One liked item is a mark, not a stretch.
 */
export function planStretch<T extends { id: string }>(items: T[], liked: Set<string>) {
  const first = items.findIndex((item) => liked.has(item.id))
  const last = items.findLastIndex((item) => liked.has(item.id))

  return items.map((_, index): PlanStretch => {
    if (first === last || index < first || index > last) return null
    if (index === first) return 'from'
    return index === last ? 'to' : 'through'
  })
}
