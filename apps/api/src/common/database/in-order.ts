/**
 * Waits for statements that were sent together, without waiting for an answer between them, and
 * answers them all in the order given, or throws what the first failed one in that order threw.
 * The server runs such statements in the order sent, and one that fails takes those behind it
 * down in its transaction: only the first failure says what went wrong. Every step is waited
 * for, so nothing a step answered is used when an earlier one failed, and none fails unheard.
 */
export async function inOrder<Steps extends readonly unknown[]>(
  ...steps: Steps
): Promise<{ -readonly [Step in keyof Steps]: Awaited<Steps[Step]> }> {
  const settled = await Promise.allSettled(steps)
  for (const step of settled) if (step.status === 'rejected') throw step.reason as Error
  return settled.map((step) => (step as PromiseFulfilledResult<unknown>).value) as never
}
