import { postgresCode } from '../filters/http-exception.filter'

/** What the database answers to every statement behind one that ended its transaction. */
const IN_FAILED_TRANSACTION = '25P02'

const echoes = (reason: unknown) => postgresCode(reason) === IN_FAILED_TRANSACTION

/**
 * Waits for statements that were sent together, without waiting for an answer between them, and
 * answers them all in the order given, or throws what the first failed one in that order threw.
 * The server runs such statements in the order sent, and one that fails takes those behind it
 * down in its transaction: only the first failure says what went wrong. A step that sends a
 * statement of its own later, behind another step's, may fail for that alone: the failure of a
 * transaction already ended is thrown only when no other is there. Every step is waited for, so
 * nothing a step answered is used when an earlier one failed, and none fails unheard.
 */
export async function inOrder<Steps extends readonly unknown[]>(
  ...steps: Steps
): Promise<{ -readonly [Step in keyof Steps]: Awaited<Steps[Step]> }> {
  const settled = await Promise.allSettled(steps)
  const failed = settled.filter((step) => step.status === 'rejected')
  const first = failed.find((step) => !echoes(step.reason)) ?? failed[0]
  if (first) throw first.reason as Error
  return settled.map((step) => (step as PromiseFulfilledResult<unknown>).value) as never
}

/**
 * Waits for steps that were sent together and are judged one by one afterwards, with the
 * caller's own checks between them: every step is waited for, so none fails unheard, and the
 * caller then awaits each in the order it judges them. One failure is thrown from here: a
 * statement the database itself refused, as that of the one of two transactions that waited for
 * each other. It ended the transaction, and every statement behind it failed for that alone,
 * in whichever step it was sent: the refusal is the one that says what went wrong.
 */
export async function answered(steps: readonly unknown[]): Promise<void> {
  const settled = await Promise.allSettled(steps.map((step) => Promise.resolve(step)))
  for (const step of settled) {
    if (step.status !== 'rejected') continue
    if (postgresCode(step.reason) !== undefined && !echoes(step.reason)) throw step.reason as Error
  }
}
