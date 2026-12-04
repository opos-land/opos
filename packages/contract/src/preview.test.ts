import { describe, expect, it } from 'vitest'
import { contract } from './index'
import { previewContract, previewEditionSchema } from './preview'

// What the orgs of an edition see of it before it is public
// (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md).

const edition = {
  id: '7f0c6b0e-3e8a-4d55-9a54-2f6f0a1c9d11',
  slug: 'summer',
  name: 'Summer',
  startsAt: '2027-06-01T00:00:00.000Z',
  endsAt: '2027-06-03T00:00:00.000Z',
  isActive: true,
  venueName: null,
  venueAddress: null,
  venueCity: null,
  venueLatitude: null,
  venueLongitude: null,
  venueNote: null,
}

describe('an edition seen before it is public', () => {
  it('is the public edition, whether it is published and the parts of it the account reads', () => {
    const seen = { ...edition, isPublished: false, reads: { page: true, shop: false } }

    expect(previewEditionSchema.parse({ ...seen, settingsNote: 'internal' })).toEqual(seen)
    expect(previewEditionSchema.safeParse({ ...seen, reads: { page: true } }).success).toBe(false)
  })
})

describe('the routes of the preview', () => {
  it('are tenant routes, the parts of an edition under its id', () => {
    expect(contract.preview).toBe(previewContract)
    const routes = Object.values(previewContract).map((procedure) => ({
      tenant: procedure['~orpc'].meta.tenant,
      method: procedure['~orpc'].route.method,
      path: procedure['~orpc'].route.path,
    }))

    expect(routes).toEqual([
      { tenant: true, method: 'GET', path: '/preview/editions' },
      { tenant: true, method: 'GET', path: '/editions/{editionId}/preview/partners' },
      { tenant: true, method: 'GET', path: '/editions/{editionId}/preview/questions' },
      { tenant: true, method: 'GET', path: '/editions/{editionId}/preview/getting-there' },
      { tenant: true, method: 'GET', path: '/editions/{editionId}/preview/shop' },
    ])
  })
})
