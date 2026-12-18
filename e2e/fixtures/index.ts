import { type Database, grantAdmin, migrationDb } from '@opos/db'
import {
  type BrowserContext,
  type BrowserContextOptions,
  expect,
  test as base,
} from '@playwright/test'
import { type Account, createAuthUser, deleteAuthUser, freshEmail } from './auth-admin'
import { type PageRequest, requestsOutside } from './boundary'
import { deleteMail } from './mailpit'
import { stack } from './stack'
import { accountIds, TenantFactory } from './tenants'
import { turnOnTwoFactor } from './two-factor'

/** Accounts made for one scenario and the addresses it used, all removed after it. */
export interface Accounts {
  /**
   * An account made through the admin API, confirmed unless told otherwise, in English unless
   * its metadata names another language (an empty `locale` for none).
   */
  create(options?: Parameters<typeof createAuthUser>[0]): Promise<Account>
  /** A fresh address for a sign-up through the UI; its account goes after the scenario too. */
  freshEmail(prefix?: string): string
}

/** An account with two-factor authentication on; `secret` computes the codes of its authenticator. */
export type AccountWithTwoFactor = Account & { secret: string }

/** Accounts for the admin application, removed after the scenario with the others. */
export interface Admins {
  /** An account holding the admin role, granted as `pnpm db:admin:grant` grants it. */
  create(options?: Parameters<typeof createAuthUser>[0]): Promise<AccountWithTwoFactor>
  /** An account with two-factor authentication on and no admin role. */
  withTwoFactor(): Promise<AccountWithTwoFactor>
  /** Grants the role to an account, anew after its second factor changed. */
  grant(email: string): Promise<void>
}

/** A language of the interface, as the applications keep it. */
export type InterfaceLocale = 'en' | 'pl'

// Where each application keeps the language a visitor chose (`LOCALE_STORAGE_KEY` of its
// `shared/lib/i18n.ts`); each origin reads only its own.
const VISITOR_LOCALE_KEYS = ['opos-panel-locale', 'opos-portal-locale', 'opos-admin-locale']

interface ScenarioOptions {
  /**
   * The language a visitor chose in every application before the scenario, `en` unless a file
   * sets another with `test.use`; `null` leaves the choice to the scenario, and the interface in
   * Polish until it makes one. The scenarios are written in the English source messages.
   */
  visitorLocale: InterfaceLocale | null
}

/** Chooses `locale` in every page of `context` that has no choice of its own yet. */
async function chooseVisitorLocale(context: BrowserContext, locale: InterfaceLocale | null) {
  if (!locale) return
  await context.addInitScript(
    ({ keys, locale }) => {
      try {
        for (const key of keys) {
          if (window.localStorage.getItem(key) === null) window.localStorage.setItem(key, locale)
        }
      } catch {
        // A page with no storage of its own, such as about:blank.
      }
    },
    { keys: VISITOR_LOCALE_KEYS, locale },
  )
}

interface ScenarioFixtures {
  /** Chooses `visitorLocale` in every page of the scenario that has no choice of its own yet. */
  visitorLanguage: void
  /**
   * Another browser of the scenario, such as a visitor's or a phone's, with `visitorLocale`
   * chosen as in the first one; `browser.newContext()` would leave it in Polish.
   */
  newContext: (options?: BrowserContextOptions) => Promise<BrowserContext>
  accounts: Accounts
  admins: Admins
  tenants: TenantFactory
  /** Fails the scenario whose pages request anything outside the applications and the API. */
  boundary: void
  /** The requests of the scenario's pages, and the way to record those of one more browser. */
  pageRequests: { requests: PageRequest[]; watch: (context: BrowserContext) => void }
}

interface WorkerFixtures {
  db: Database
}

// Scenarios share no data: each one makes its own accounts and tenants, and removes them and
// its mail from Mailpit afterwards. The slugs of its deleted tenants stay retired until a later run
// frees them (fixtures/global-setup.ts).
export const test = base.extend<ScenarioOptions & ScenarioFixtures, WorkerFixtures>({
  visitorLocale: ['en', { option: true }],

  visitorLanguage: [
    async ({ context, visitorLocale }, use) => {
      await chooseVisitorLocale(context, visitorLocale)
      await use()
    },
    { auto: true },
  ],

  newContext: async ({ browser, visitorLocale, pageRequests }, use) => {
    const opened: BrowserContext[] = []
    await use(async (options) => {
      const context = await browser.newContext(options)
      opened.push(context)
      // A second browser of the scenario keeps the boundary as the first does.
      pageRequests.watch(context)
      await chooseVisitorLocale(context, visitorLocale)
      return context
    })
    await Promise.all(opened.map((context) => context.close()))
  },

  // What every page of the scenario requests, in the scenario's own browser and in each one
  // `newContext` opens, for `boundary` to judge.
  // Playwright reads a fixture's dependencies from the first parameter's pattern.
  // eslint-disable-next-line no-empty-pattern
  pageRequests: async ({}, use) => {
    const requests: PageRequest[] = []
    await use({
      requests,
      watch: (context) => {
        context.on('request', (request) => {
          // A request of a service worker has no frame: it counts as one of no origin.
          let frameOrigin: string | null = null
          try {
            const origin = new URL(request.frame().url()).origin
            frameOrigin = origin === 'null' ? null : origin
          } catch {
            // no frame, or none with a URL
          }
          requests.push({
            url: request.url(),
            frameOrigin,
            navigation: request.isNavigationRequest(),
          })
        })
      },
    })
  },

  // The BFF boundary: the browser talks to the panel, the portal, the admin application and the
  // API alone. A request to Supabase or to anything else, from any page of the scenario, fails
  // it; so does a page of one application requesting another, unless it is a navigation.
  boundary: [
    async ({ context, pageRequests }, use) => {
      pageRequests.watch(context)
      await use()
      expect(
        requestsOutside(pageRequests.requests, {
          api: new URL(stack.api).origin,
          applications: [stack.panel, stack.portal, stack.admin].map((url) => new URL(url).origin),
          maps: {
            tiles: 'https://tiles.openfreemap.org',
            applications: [stack.portal, stack.panel].map((url) => new URL(url).origin),
          },
        }),
        'requests outside the origin of their page and the API',
      ).toEqual([])
    },
    { auto: true },
  ],

  db: [
    // Playwright reads a fixture's dependencies from the first parameter's pattern.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const db = migrationDb(stack.databaseUrl)
      await use(db)
      await db.$client.end()
    },
    { scope: 'worker' },
  ],

  accounts: async ({ db }, use) => {
    const ids: string[] = []
    const emails: string[] = []
    await use({
      async create(options = {}) {
        // In English, as the scenarios are, unless the scenario names the account's language.
        const account = await createAuthUser({
          email: freshEmail(),
          ...options,
          metadata: { locale: 'en', ...options.metadata },
        })
        ids.push(account.id)
        emails.push(account.email)
        return account
      },
      freshEmail(prefix) {
        const email = freshEmail(prefix)
        emails.push(email)
        return email
      },
    })
    const all = new Set([...ids, ...(await accountIds(db, emails))])
    await Promise.all([...all].map(deleteAuthUser))
    await Promise.all(emails.map(deleteMail))
  },

  // Through `accounts`, so the admins go with the scenario's other accounts; the role goes with
  // its account.
  admins: async ({ db, accounts }, use) => {
    const withTwoFactor = async (options: Parameters<typeof createAuthUser>[0] = {}) => {
      const account = await accounts.create(options)
      return { ...account, secret: await turnOnTwoFactor(account) }
    }
    await use({
      async create(options) {
        const account = await withTwoFactor(options)
        await grantAdmin(db, account.email)
        return account
      },
      withTwoFactor: () => withTwoFactor(),
      async grant(email) {
        await grantAdmin(db, email)
      },
    })
  },

  // Depends on accounts, so its tenants are removed before the accounts heading them.
  tenants: async ({ db, accounts: _accounts }, use) => {
    const factory = new TenantFactory(db)
    await use(factory)
    await factory.cleanup()
  },
})

export { expect } from '@playwright/test'
