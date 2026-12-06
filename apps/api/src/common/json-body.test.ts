import { describe, expect, it } from 'vitest'

import { requireJsonBody, requireParsedBody } from './json-body'

function run(
  headers: Record<string, string>,
  guard: typeof requireJsonBody | typeof requireParsedBody = requireJsonBody,
  body?: unknown,
) {
  const outcome: { next: boolean; status?: number } = { next: false }
  guard(
    { headers, body },
    {
      status(code) {
        outcome.status = code
        return { json() {} }
      },
    },
    () => {
      outcome.next = true
    },
  )
  return outcome
}

describe('requireJsonBody', () => {
  it.each([
    ['application/json', true],
    ['application/json; charset=utf-8', true],
    ['APPLICATION/JSON', true],
    ['application/json-x', false],
    ['application/json.evil', false],
    ['application/json/x', false],
    ['application/jsonx', false],
    ['application/json \t; charset=utf-8', true],
    // The parsers trim a space and a tab only: a type they would not read must not pass.
    [`application/json${String.fromCharCode(0xa0)}`, false],
    [`application/json${String.fromCharCode(0xfeff)}`, false],
    [`application/json${String.fromCharCode(0x2028)}; charset=utf-8`, false],
    ['text/plain', false],
    ['', false],
  ])('a body of type %s passes: %s', (type, passes) => {
    const outcome = run({ 'content-type': type, 'content-length': '2' })
    expect(outcome.next).toBe(passes)
    expect(outcome.status).toBe(passes ? undefined : 415)
  })

  it('lets a request without a body through, whatever its type', () => {
    expect(run({ 'content-type': 'text/plain' }).next).toBe(true)
  })

  it('treats a chunked body as a body', () => {
    expect(run({ 'transfer-encoding': 'chunked' }).status).toBe(415)
  })

  it.each([
    ['gzip', false],
    ['deflate', false],
    ['br', false],
    ['identity', true],
    ['IDENTITY', true],
  ])('a body of encoding %s passes: %s', (encoding, passes) => {
    const outcome = run({
      'content-type': 'application/json',
      'content-length': '2',
      'content-encoding': encoding,
    })
    expect(outcome.next).toBe(passes)
    expect(outcome.status).toBe(passes ? undefined : 415)
  })
})

describe('requireParsedBody', () => {
  it('refuses a body that no parser read', () => {
    const outcome = run(
      { 'content-type': 'application/json', 'content-length': '2' },
      requireParsedBody,
    )
    expect(outcome.status).toBe(415)
  })

  it('lets a parsed body through', () => {
    const outcome = run(
      { 'content-type': 'application/json', 'content-length': '2' },
      requireParsedBody,
      {},
    )
    expect(outcome.next).toBe(true)
  })

  it('lets a request without a body through', () => {
    expect(run({}, requireParsedBody).next).toBe(true)
  })
})
