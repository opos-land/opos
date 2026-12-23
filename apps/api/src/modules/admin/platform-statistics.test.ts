import { describe, expect, it } from 'vitest'
import {
  type CountedEdition,
  type CountedTenant,
  lastMonths,
  tenantStatistics,
} from './platform-statistics'

// How the numbers of the platform's statistics come from the rows the database answers
// (docs/specs/0035-platform-statistics.md, S4-S10).

const NOW = new Date('2027-03-10T12:00:00Z')

const tenant = (id: string, values: Partial<CountedTenant> = {}): CountedTenant => ({
  id,
  name: `Convention ${id}`,
  timezone: 'Europe/Warsaw',
  suspendedAt: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  ...values,
})

const edition = (tenantId: string, values: Partial<CountedEdition> = {}): CountedEdition => ({
  tenantId,
  startsAt: new Date('2027-06-01T08:00:00Z'),
  endsAt: new Date('2027-06-03T18:00:00Z'),
  isPublished: false,
  shopOpen: false,
  ...values,
})

const past = {
  startsAt: new Date('2026-06-01T08:00:00Z'),
  endsAt: new Date('2026-06-03T18:00:00Z'),
}
const underWay = {
  startsAt: new Date('2027-03-09T08:00:00Z'),
  endsAt: new Date('2027-03-11T18:00:00Z'),
}

const statistics = (
  tenants: CountedTenant[],
  editions: CountedEdition[] = [],
  files: { tenantId: string; bytes: number }[] = [],
) => tenantStatistics({ tenants, editions, files, now: NOW })

const stageOf = (...editions: CountedEdition[]) =>
  statistics([tenant('a')], editions).tenantRows[0]!.stage

describe('the stage of a tenant', () => {
  it('is the furthest one any of its editions has reached', () => {
    expect(stageOf()).toBe('no-edition')
    expect(stageOf(edition('a'))).toBe('edition')
    expect(stageOf(edition('a'), edition('a', { ...past, isPublished: true }))).toBe('published')
    expect(
      stageOf(edition('a', { ...past, isPublished: true, shopOpen: true }), edition('a')),
    ).toBe('open-shop')
  })

  it('takes no open shop of an edition that is not published for one buyers reach', () => {
    expect(stageOf(edition('a', { shopOpen: true }))).toBe('edition')
    expect(
      stageOf(edition('a', { shopOpen: true }), edition('a', { ...past, isPublished: true })),
    ).toBe('published')
  })

  it("is never raised by another tenant's edition", () => {
    const { tenantRows } = statistics(
      [tenant('a'), tenant('b')],
      [edition('b', { isPublished: true, shopOpen: true })],
    )

    expect(tenantRows.find((row) => row.id === 'a')?.stage).toBe('no-edition')
  })
})

describe('the counts of tenants', () => {
  it('count one further on in every stage before it, and no suspended one in any', () => {
    const { tenants } = statistics(
      [
        tenant('none'),
        tenant('draft'),
        tenant('published'),
        tenant('open'),
        tenant('off', { suspendedAt: new Date('2027-01-01T00:00:00Z') }),
      ],
      [
        edition('draft'),
        edition('published', { isPublished: true }),
        edition('open', { isPublished: true, shopOpen: true }),
        edition('off', { isPublished: true, shopOpen: true }),
      ],
    )

    expect(tenants).toEqual({
      active: 4,
      suspended: 1,
      recent: 0,
      withEdition: 3,
      withPublishedEdition: 2,
      withOpenShop: 1,
    })
  })

  it('count the ones of the last 30 days as new, suspended or not', () => {
    const { tenants } = statistics([
      tenant('new', { createdAt: new Date('2027-02-08T12:00:01Z') }),
      tenant('old', { createdAt: new Date('2027-02-08T12:00:00Z') }),
      tenant('off', {
        createdAt: new Date('2027-03-01T00:00:00Z'),
        suspendedAt: new Date('2027-03-02T00:00:00Z'),
      }),
    ])

    expect(tenants.recent).toBe(2)
  })
})

describe('the counts of editions', () => {
  it('tell the published ones by when they take place, and count the others apart', () => {
    const { editions } = statistics(
      [tenant('a'), tenant('off', { suspendedAt: new Date('2027-01-01T00:00:00Z') })],
      [
        edition('a', { isPublished: true }),
        edition('a', { ...underWay, isPublished: true }),
        edition('a', { ...past, isPublished: true }),
        edition('a', { ...past, isPublished: true }),
        edition('a'),
        edition('a', past),
        edition('off', { isPublished: true }),
      ],
    )

    expect(editions).toEqual({ coming: 1, underWay: 1, past: 2, unpublished: 2 })
  })

  it('take one that starts now as under way and one that ends now as past', () => {
    const { editions } = statistics(
      [tenant('a')],
      [
        edition('a', { startsAt: NOW, isPublished: true }),
        edition('a', { ...past, endsAt: NOW, isPublished: true }),
      ],
    )

    expect(editions).toEqual({ coming: 0, underWay: 1, past: 1, unpublished: 0 })
  })
})

describe('the nearest edition of a tenant', () => {
  const nearest = (...editions: CountedEdition[]) =>
    statistics([tenant('a')], editions).tenantRows[0]!.nearestEdition

  // The editions are read in no order, so the one meant stands between the others.
  it('is the one under way or coming that starts first, published or not', () => {
    const coming = edition('a', {
      startsAt: new Date('2027-05-01T08:00:00Z'),
      endsAt: new Date('2027-05-02T18:00:00Z'),
    })
    const later = edition('a', { isPublished: true })
    const ended = edition('a', { ...past, isPublished: true })

    expect(nearest(later, coming, ended)).toEqual({
      startsAt: '2027-05-01T08:00:00.000Z',
      endsAt: '2027-05-02T18:00:00.000Z',
      isPublished: false,
    })
    expect(nearest(coming, edition('a', underWay), ended)).toEqual({
      startsAt: underWay.startsAt.toISOString(),
      endsAt: underWay.endsAt.toISOString(),
      isPublished: false,
    })
  })

  // The editions are read in no order, so an equal start must not leave the choice to it.
  it('is the published one of two that start or end together, however they are read', () => {
    const draft = edition('a', { endsAt: new Date('2027-06-02T18:00:00Z') })
    const shown = edition('a', { isPublished: true })
    for (const read of [
      [draft, shown],
      [shown, draft],
    ])
      expect(nearest(...read)).toMatchObject({ isPublished: true })

    const endedDraft = edition('a', { ...past, startsAt: new Date('2026-05-31T08:00:00Z') })
    const endedShown = edition('a', { ...past, isPublished: true })
    for (const read of [
      [endedDraft, endedShown],
      [endedShown, endedDraft],
    ])
      expect(nearest(...read)).toMatchObject({ isPublished: true })
  })

  it('is the last that ended when none is ahead, and none without an edition', () => {
    expect(
      nearest(
        edition('a', {
          startsAt: new Date('2025-06-01T08:00:00Z'),
          endsAt: new Date('2025-06-03T18:00:00Z'),
        }),
        edition('a', { ...past, isPublished: true }),
        edition('a', {
          startsAt: new Date('2024-06-01T08:00:00Z'),
          endsAt: new Date('2024-06-03T18:00:00Z'),
        }),
      ),
    ).toEqual({
      startsAt: '2026-06-01T08:00:00.000Z',
      endsAt: '2026-06-03T18:00:00.000Z',
      isPublished: true,
    })
    expect(nearest()).toBeNull()
  })
})

describe('the rows of tenants', () => {
  it('begin with the edition that starts first, and go on in the order they were read', () => {
    const { tenantRows } = statistics(
      [tenant('a'), tenant('b'), tenant('c'), tenant('d'), tenant('e')],
      [edition('b', past), edition('d'), edition('e', underWay)],
    )

    expect(tenantRows.map((row) => row.id)).toEqual(['e', 'd', 'a', 'b', 'c'])
  })

  it('hold the size of their files, and that they are suspended', () => {
    const { tenantRows } = statistics(
      [tenant('a'), tenant('b', { suspendedAt: new Date('2027-01-01T00:00:00Z') })],
      [],
      [{ tenantId: 'b', bytes: 2048 }],
    )

    expect(tenantRows).toEqual([
      {
        id: 'a',
        name: 'Convention a',
        timezone: 'Europe/Warsaw',
        suspended: false,
        stage: 'no-edition',
        nearestEdition: null,
        fileBytes: 0,
      },
      expect.objectContaining({ id: 'b', suspended: true, fileBytes: 2048 }),
    ])
  })
})

describe('the last months', () => {
  it('are the twelve up to the current one, a month nobody counted in at zero', () => {
    const months = lastMonths(
      [
        { month: '2026-04', accounts: 3 },
        { month: '2027-03', accounts: 5 },
      ],
      NOW,
    )

    expect(months).toHaveLength(12)
    expect(months[0]).toEqual({ month: '2026-04', accounts: 3 })
    expect(months[1]).toEqual({ month: '2026-05', accounts: 0 })
    expect(months[8]).toEqual({ month: '2026-12', accounts: 0 })
    expect(months[9]).toEqual({ month: '2027-01', accounts: 0 })
    expect(months[11]).toEqual({ month: '2027-03', accounts: 5 })
  })

  it('turn with the month of Polish time, not of UTC', () => {
    expect(lastMonths([], new Date('2027-03-31T21:59:59Z')).at(-1)?.month).toBe('2027-03')
    expect(lastMonths([], new Date('2027-03-31T22:00:00Z')).at(-1)?.month).toBe('2027-04')
  })
})
