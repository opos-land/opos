/**
 * `part` of `whole` as `percent` writes it, or null when there is nothing to take a share of. A
 * few never read as none, nor nearly all as all, whatever the percentage rounds to.
 */
export function share(part: number, whole: number, percent: (value: number) => string) {
  if (whole === 0) return null
  const value = part / whole
  if (value > 0 && value < 0.01) return `<${percent(0.01)}`
  if (value > 0.99 && value < 1) return `>${percent(0.99)}`
  return percent(value)
}
