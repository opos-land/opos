import { describe, expect, it } from 'vitest'
import { signatureHeader, signedEvent, TOLERANCE_SECONDS } from './signature'

// The signature of a Stripe webhook (docs/specs/0032-stripe.md, N1): an HMAC with SHA-256 over
// the timestamp, a dot and the bytes of the request as they came, with the endpoint's secret.

const SECRET = 'whsec_documented_example'
const RAW = '{"id":"evt_1","type":"checkout.session.completed"}'
const AT = 1_700_000_000
// Worked out apart from the module: printf '%s' "1700000000.$RAW" | openssl dgst -sha256 -hmac "$SECRET"
const EXPECTED = 'df50a3359611d91ec3e8c128098acf47be4c79e869728159beb580341d5bc8de'

const now = (seconds: number) => new Date(seconds * 1000)

describe('the signature of a Stripe notification', () => {
  it('is the HMAC of the timestamp and the bytes as they came', () => {
    expect(signatureHeader(Buffer.from(RAW), SECRET, AT)).toBe(`t=${AT},v1=${EXPECTED}`)
  })

  it('opens the event once its signature holds', () => {
    expect(signedEvent(Buffer.from(RAW), `t=${AT},v1=${EXPECTED}`, SECRET, now(AT))).toEqual({
      id: 'evt_1',
      type: 'checkout.session.completed',
    })
  })

  it('holds when any of several v1 signatures matches, and reads nothing else of the header', () => {
    const header = `t=${AT},v0=${'0'.repeat(64)},v1=${'f'.repeat(64)},v1=${EXPECTED}`
    expect(signedEvent(Buffer.from(RAW), header, SECRET, now(AT))).toBeDefined()
  })

  it('takes a header sent twice as the first one', () => {
    const header = [`t=${AT},v1=${EXPECTED}`, `t=${AT},v1=${'f'.repeat(64)}`]
    expect(signedEvent(Buffer.from(RAW), header, SECRET, now(AT))).toBeDefined()
  })

  it('holds within five minutes of its timestamp, either way, and not after', () => {
    const header = `t=${AT},v1=${EXPECTED}`
    expect(TOLERANCE_SECONDS).toBe(300)
    expect(signedEvent(Buffer.from(RAW), header, SECRET, now(AT + 300))).toBeDefined()
    expect(signedEvent(Buffer.from(RAW), header, SECRET, now(AT - 300))).toBeDefined()
    expect(signedEvent(Buffer.from(RAW), header, SECRET, now(AT + 301))).toBeUndefined()
    expect(signedEvent(Buffer.from(RAW), header, SECRET, now(AT - 301))).toBeUndefined()
  })

  it.each([
    ['another secret', Buffer.from(RAW), `t=${AT},v1=${EXPECTED}`, 'whsec_another'],
    ['other bytes', Buffer.from(RAW.replace('evt_1', 'evt_2')), `t=${AT},v1=${EXPECTED}`, SECRET],
    ['the same JSON spaced', Buffer.from(RAW.replace(',', ', ')), `t=${AT},v1=${EXPECTED}`, SECRET],
    ['another timestamp', Buffer.from(RAW), `t=${AT + 1},v1=${EXPECTED}`, SECRET],
    ['no v1', Buffer.from(RAW), `t=${AT},v0=${EXPECTED}`, SECRET],
    ['no timestamp', Buffer.from(RAW), `v1=${EXPECTED}`, SECRET],
    ['a timestamp that is no number', Buffer.from(RAW), `t=soon,v1=${EXPECTED}`, SECRET],
    ['a short signature', Buffer.from(RAW), `t=${AT},v1=${EXPECTED.slice(2)}`, SECRET],
    ['no header', Buffer.from(RAW), undefined, SECRET],
    ['no bytes', undefined, `t=${AT},v1=${EXPECTED}`, SECRET],
  ])('does not hold with %s', (_case, raw, header, secret) => {
    expect(signedEvent(raw, header, secret, now(AT))).toBeUndefined()
  })

  it('opens nothing that is not JSON, signed or not', () => {
    const raw = Buffer.from('not json')
    expect(signedEvent(raw, signatureHeader(raw, SECRET, AT), SECRET, now(AT))).toBeUndefined()
  })
})
