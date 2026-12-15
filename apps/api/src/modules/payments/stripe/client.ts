/** Where Stripe's API answers. */
export const STRIPE_ADDRESS = 'https://api.stripe.com'

/**
 * The version of Stripe's API every call names, whatever the account's default: the fields the
 * module reads, and the capture of a card payment apart from the other methods, are those of
 * this version.
 */
export const STRIPE_VERSION = '2026-11-18.endive'

/** How long a call to Stripe may take before it counts as one that did not answer. */
export const CALL_TIMEOUT_MS = 10_000

/** An answer of Stripe's API: its HTTP status and its body, when the body was JSON. */
export interface Answer {
  status: number
  body: unknown
}

type Field = string | number | boolean | undefined | null | Field[] | { [name: string]: Field }

/**
 * The fields of a request as Stripe takes them: form-encoded, a nested field named with brackets,
 * an item of a list by its index. A field left undefined or null is not sent.
 */
export function formOf(fields: Record<string, Field>): string {
  const pairs = new URLSearchParams()
  const add = (name: string, value: Field) => {
    if (value === undefined || value === null) return
    if (Array.isArray(value)) value.forEach((item, index) => add(`${name}[${index}]`, item))
    else if (typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) add(`${name}[${key}]`, item)
    } else pairs.append(name, String(value))
  }
  for (const [name, value] of Object.entries(fields)) add(name, value)
  return pairs.toString()
}

/**
 * Calls Stripe's REST API with an account's key as a bearer token and the pinned version. A
 * write may carry an idempotency key, which Stripe answers as the first call for 24 hours. A call
 * that does not answer in time, or cannot be made, throws: the caller answers it as a provider
 * out of reach. Nothing here is logged: a request carries the key and the buyer's email.
 */
export class StripeClient {
  constructor(
    private readonly address = STRIPE_ADDRESS,
    private readonly timeoutMs = CALL_TIMEOUT_MS,
  ) {}

  async call(
    apiKey: string,
    method: 'GET' | 'POST',
    path: string,
    fields: Record<string, Field> = {},
    idempotencyKey?: string,
  ): Promise<Answer> {
    const form = formOf(fields)
    const base = this.address.replace(/\/+$/, '')
    const url = method === 'GET' && form ? `${base}${path}?${form}` : `${base}${path}`
    const response = await fetch(url, {
      method,
      headers: {
        authorization: `Bearer ${apiKey}`,
        'stripe-version': STRIPE_VERSION,
        ...(method === 'POST' && { 'content-type': 'application/x-www-form-urlencoded' }),
        ...(idempotencyKey && { 'idempotency-key': idempotencyKey }),
      },
      body: method === 'POST' ? form : undefined,
      signal: AbortSignal.timeout(this.timeoutMs),
      redirect: 'error',
    })
    let parsed: unknown
    try {
      parsed = await response.json()
    } catch (error) {
      // A body that came whole and is not JSON is none; one cut off or late is no answer.
      if (!(error instanceof SyntaxError)) throw error
      parsed = undefined
    }
    return { status: response.status, body: parsed }
  }
}
