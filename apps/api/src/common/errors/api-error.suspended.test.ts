import { describe, expect, it } from 'vitest'
import {
  ApiError,
  forbidden,
  suspendedAsNotFound,
  suspendedAsReason,
  tenantSuspended,
} from './api-error'

// A public route answers a suspended convention as an unknown address, also when the suspension
// landed between the lookup of the address and the opening of the tenant's transaction.
describe('suspendedAsNotFound', () => {
  it('turns the refusal of a suspended tenant into a 404 that names no suspension', () => {
    let thrown: unknown
    try {
      suspendedAsNotFound('convention')(tenantSuspended())
    } catch (error) {
      thrown = error
    }

    expect(thrown).toBeInstanceOf(ApiError)
    expect(thrown).toMatchObject({ code: 'request.not-found', message: 'Unknown convention' })
    expect((thrown as ApiError).getStatus()).toBe(404)
  })

  it.each([forbidden(), new Error('database down')])('passes %s on as it is', (error) => {
    expect(() => suspendedAsNotFound('convention')(error)).toThrow(error)
  })
})

// A provider's notification of a suspended convention's attempt is not taken, and the route that
// takes it says why, as of any other notification it does not take.
describe('suspendedAsReason', () => {
  it('turns the refusal of a suspended tenant into the reason it is given', () => {
    expect(suspendedAsReason('its convention is suspended')(tenantSuspended())).toBe(
      'its convention is suspended',
    )
  })

  it.each([
    forbidden(),
    new Error('database down'),
    // The code alone, of something that is no refusal of the API's own.
    Object.assign(new Error('The convention is suspended'), { code: 'tenant.suspended' }),
  ])('passes %s on as it is', (error) => {
    expect(() => suspendedAsReason('its convention is suspended')(error)).toThrow(error)
  })
})
