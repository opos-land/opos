/**
 * Runs `work` and answers what it answered, or fails as it failed, no sooner than `ms` after the
 * start: the time of the answer then tells nothing of the work, as long as the work takes less.
 */
export async function atLeast<T>(ms: number, work: () => Promise<T>): Promise<T> {
  const floor = new Promise((resolve) => setTimeout(resolve, ms))
  try {
    return await work()
  } finally {
    await floor
  }
}
