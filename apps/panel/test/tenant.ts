import { type useTenantTime } from '../src/features/tenants/hooks/use-tenant-time'
import { atLeast, type EditionAccess, type Level } from '../src/features/tenants/model/permissions'

/** The member's levels in the tenant; an edition's levels are the same in every edition. */
export interface Levels extends EditionAccess {
  isHead: boolean
  settings: Level
  branding: Level
  shop: Level
}

export interface TenantsMock {
  /**
   * The member's levels, unset ones `none`. The object is read on every render: a test changes
   * the access by changing it, as a `vi.hoisted` one.
   */
  access?: Partial<Levels>
  /** Functions of `useTenantTime` over the defaults, such as another time zone or format. */
  time?: Partial<ReturnType<typeof useTenantTime>>
}

const NONE: Levels = {
  isHead: false,
  settings: 'none',
  branding: 'none',
  shop: 'none',
  program: 'none',
  websiteContent: 'none',
  editionPage: 'none',
  tickets: 'none',
}

/**
 * The tenants feature for the `vi.mock` factory of a screen inside the tenant layout: Convention A,
 * the member's levels, the real `atLeast`, and dates written plainly, `at <ISO>`, so that a test
 * reads them at a glance. The access holds the levels alone, none of what is derived from them.
 * A factory is hoisted above the imports, so it imports this file itself:
 *
 * ```ts
 * const access = vi.hoisted<Partial<Levels>>(() => ({ tickets: 'none' }))
 * vi.mock('../../tenants', async () =>
 *   (await import('../../../../test/tenant')).tenantsMock({ access }),
 * )
 * ```
 */
export function tenantsMock({ access = {}, time = {} }: TenantsMock = {}) {
  return {
    atLeast,
    useCurrentTenant: () => {
      const levels = { ...NONE, ...access }
      return {
        tenant: { slug: 'convention-a', name: 'Convention A', timezone: 'Europe/Warsaw' },
        access: {
          isHead: levels.isHead,
          settings: levels.settings,
          branding: levels.branding,
          shop: levels.shop,
          edition: (): EditionAccess => ({
            program: levels.program,
            websiteContent: levels.websiteContent,
            editionPage: levels.editionPage,
            tickets: levels.tickets,
          }),
        },
        api: {},
      }
    },
    useTenantTime: () => ({
      timeZone: 'Europe/Warsaw',
      format: (iso: string) => `at ${iso}`,
      range: (start: string, end: string) => `${start} to ${end}`,
      toInput: (iso: string) => iso.slice(0, 16),
      fromInput: (value: string): string | null => `${value}:00.000Z`,
      ...time,
    }),
  }
}
