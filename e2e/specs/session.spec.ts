import { type BrowserContext, type Page, type Response } from '@playwright/test'
import { expect, test } from '../fixtures'
import {
  notification,
  openPanelAccountPage,
  panelUrl,
  portalUrl,
  signInThroughLink,
  signInToPanel,
  signInToPortal,
  signOutOfPanel,
  signOutOfPortal,
} from '../fixtures/ui'
import { stack } from '../fixtures/stack'

// The session the panel and the portal share on the API's cookies: the refresh, two tabs
// refreshing together, a sign-out that reaches the other tab, another account signing in after a
// sign-out, an outage during a refresh, and one sign-in for both applications that opens no
// route of the panel from a page of the portal. They run in a real browser, with real cookies,
// navigator.locks and BroadcastChannel.

const ACCESS_COOKIE = 'opos_access'

const accessCookie = async (context: BrowserContext) =>
  (await context.cookies()).find((cookie) => cookie.name === ACCESS_COOKIE)

/** What the access cookie's expiry does: the browser stops sending it. */
const expireAccess = (context: BrowserContext) => context.clearCookies({ name: ACCESS_COOKIE })

// The portal's account page draws its heading while `GET /me` is out, so what shows a session is
// its data.
const signedIn = (page: Page, email: string) => page.getByText(`Signed in as ${email}`)

const isRefresh = (response: Response) =>
  new URL(response.url()).pathname === '/auth/refresh' && response.request().method() === 'POST'

async function signedInHead({
  page,
  accounts,
  tenants,
}: Pick<Parameters<Parameters<typeof test>[2]>[0], 'page' | 'accounts' | 'tenants'>) {
  const head = await accounts.create()
  const tenant = await tenants.create({ headEmail: head.email })
  await signInToPanel(page, head.email, head.password)
  const team = panelUrl(`/${tenant.slug}/settings/team`)
  await page.goto(team)
  await expect(page.getByRole('link', { name: 'Invite to the team' })).toBeVisible()
  return { head, tenant, team }
}

test.describe('the panel session', () => {
  test('an expired access cookie is renewed by POST /auth/refresh and the panel stays signed in', async ({
    page,
    accounts,
    tenants,
  }) => {
    const { team } = await signedInHead({ page, accounts, tenants })
    await expireAccess(page.context())
    expect(await accessCookie(page.context())).toBeUndefined()

    const refreshed = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/auth/refresh' &&
        response.request().method() === 'POST',
    )
    await page.goto(team)

    expect((await refreshed).ok()).toBe(true)
    await expect(page.getByRole('link', { name: 'Invite to the team' })).toBeVisible()
    expect(await accessCookie(page.context())).toBeDefined()
  })

  test('two tabs refreshing together both stay signed in', async ({ page, accounts, tenants }) => {
    const { team } = await signedInHead({ page, accounts, tenants })
    const other = await page.context().newPage()
    await other.goto(team)
    await expect(other.getByRole('link', { name: 'Invite to the team' })).toBeVisible()
    await expireAccess(page.context())

    await Promise.all([page.reload(), other.reload()])

    for (const tab of [page, other]) {
      await expect(tab.getByRole('link', { name: 'Invite to the team' })).toBeVisible()
      await expect(tab).not.toHaveURL(/\/login/)
    }
    expect(await accessCookie(page.context())).toBeDefined()
  })

  test('signing out in one tab takes the other tab off the account screens without a reload', async ({
    page,
    accounts,
    tenants,
  }) => {
    const { head, team } = await signedInHead({ page, accounts, tenants })
    const other = await page.context().newPage()
    await other.goto(team)
    await expect(other.getByRole('link', { name: 'Invite to the team' })).toBeVisible()

    await signOutOfPanel(page, head.email)

    await expect(other).toHaveURL(/\/login/)
  })

  test('another account signing in after a sign-out starts in its own convention, not on the page left behind', async ({
    page,
    accounts,
    tenants,
  }) => {
    const first = await accounts.create()
    const firstTenant = await tenants.create({ headEmail: first.email })
    await tenants.addEdition(firstTenant.id, { name: 'First edition', isActive: true })
    const second = await accounts.create()
    const secondTenant = await tenants.create({ headEmail: second.email })
    const secondEdition = await tenants.addEdition(secondTenant.id, {
      name: 'Second edition',
      isActive: true,
    })

    await signInToPanel(page, first.email, first.password)
    await expect(page.getByRole('navigation', { name: 'First edition' })).toBeVisible()
    await signOutOfPanel(page, first.email)
    // The sign-in screen keeps the page left behind as ?redirect=; the next account signs in there.
    await expect(page).toHaveURL(/\/login\?redirect=/)
    await page.getByLabel('Email', { exact: true }).fill(second.email)
    await page.getByLabel('Password', { exact: true }).fill(second.password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()

    await expect(page).toHaveURL(panelUrl(`/${secondTenant.slug}/editions/${secondEdition.slug}`))
    await expect(page.getByRole('navigation', { name: 'Second edition' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'No permissions' })).toHaveCount(0)
  })

  test('a refresh answered 503 keeps the account signed in and shows "try again"', async ({
    page,
    accounts,
    tenants,
  }) => {
    const { head, team } = await signedInHead({ page, accounts, tenants })
    await openPanelAccountPage(page, head.email)
    await page.route('**/auth/refresh', (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'server.unavailable' }),
      }),
    )
    await expireAccess(page.context())

    // Saving the interface language is a request the screen has not made yet, so it needs a session.
    await page.getByLabel('Interface language').selectOption('pl')

    await expect(
      notification(page, 'error', 'The service is temporarily unavailable. Try again in a moment.'),
    ).toBeVisible()
    await expect(page.getByText('Your session has ended')).toHaveCount(0)
    await expect(page).not.toHaveURL(/\/login/)

    // The refresh cookie was never spent, so the session is still there once the API answers.
    await page.unroute('**/auth/refresh')
    await page.goto(team)
    await expect(page.getByRole('link', { name: 'Invite to the team' })).toBeVisible()
  })
})

test.describe('the portal session', () => {
  async function signedInAttendee({
    page,
    accounts,
  }: Pick<Parameters<Parameters<typeof test>[2]>[0], 'page' | 'accounts'>) {
    const attendee = await accounts.create()
    await signInToPortal(page, attendee.email, attendee.password)
    await page.goto(portalUrl('/account'))
    await expect(signedIn(page, attendee.email)).toBeVisible()
    // The profile's summary is a read of its own, so a request the screen has not made is left.
    await expect(page.getByText('Your profile is private: only you see it.')).toBeVisible()
    return attendee
  }

  test(
    'signing in from the header leads back to the page it was pressed on',
    { tag: '@mobile' },
    async ({ page, accounts, tenants }) => {
      const attendee = await accounts.create()
      const tenant = await tenants.create({ headEmail: (await accounts.create()).email })
      const convention = portalUrl(`/${tenant.slug}`)
      const header = page.getByRole('banner')
      await page.goto(convention)

      await signInThroughLink(header.getByRole('link', { name: 'Sign in' }), attendee)

      await expect(page).toHaveURL(convention)
      await expect(header.getByRole('link', { name: 'Account', exact: true })).toBeVisible()
    },
  )

  test('an expired access cookie is renewed by POST /auth/refresh and the portal stays signed in', async ({
    page,
    accounts,
  }) => {
    const attendee = await signedInAttendee({ page, accounts })
    await expireAccess(page.context())
    expect(await accessCookie(page.context())).toBeUndefined()

    const refreshed = page.waitForResponse(isRefresh)
    await page.goto(portalUrl('/account'))

    expect((await refreshed).ok()).toBe(true)
    await expect(signedIn(page, attendee.email)).toBeVisible()
    await expect(page).not.toHaveURL(/\/login/)
    expect(await accessCookie(page.context())).toBeDefined()
  })

  test('two pages refreshing together both stay signed in', async ({ page, accounts }) => {
    const attendee = await signedInAttendee({ page, accounts })
    const other = await page.context().newPage()
    await other.goto(portalUrl('/account'))
    await expect(signedIn(other, attendee.email)).toBeVisible()
    await expireAccess(page.context())

    await Promise.all([page.reload(), other.reload()])

    for (const tab of [page, other]) {
      await expect(signedIn(tab, attendee.email)).toBeVisible()
      await expect(tab).not.toHaveURL(/\/login/)
    }
    expect(await accessCookie(page.context())).toBeDefined()
  })

  test('signing out in one page takes the other off the account screens without a reload', async ({
    page,
    accounts,
  }) => {
    const attendee = await signedInAttendee({ page, accounts })
    const other = await page.context().newPage()
    await other.goto(portalUrl('/account'))
    await expect(signedIn(other, attendee.email)).toBeVisible()

    await signOutOfPortal(page)

    await expect(other).toHaveURL(/\/login/)
  })

  test('a refresh answered 503 keeps the account signed in and shows "try again"', async ({
    page,
    accounts,
  }) => {
    const attendee = await signedInAttendee({ page, accounts })
    await page.route('**/auth/refresh', (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'server.unavailable' }),
      }),
    )
    await expireAccess(page.context())

    // Saving the interface language is a request the screen has not made yet, so it needs a session.
    await page.getByLabel('Interface language').selectOption('pl')

    await expect(
      notification(page, 'error', 'The service is temporarily unavailable. Try again in a moment.'),
    ).toBeVisible()
    await expect(page.getByText('Your session has ended')).toHaveCount(0)
    await expect(page).not.toHaveURL(/\/login/)

    // The refresh cookie was never spent, so the session is still there once the API answers.
    await page.unroute('**/auth/refresh')
    await page.goto(portalUrl('/account'))
    await expect(signedIn(page, attendee.email)).toBeVisible()
  })
})

// docs/ARCHITECTURE.md, Sessions and sign-in: one session for the portal and the panel, and the
// portal's origin kept to the routes of the portal.
test.describe('the session the portal and the panel share', () => {
  test('an account signed in to the panel is signed in to the portal, with no form', async ({
    page,
    accounts,
    tenants,
  }) => {
    const { head } = await signedInHead({ page, accounts, tenants })

    await page.goto(portalUrl('/account'))

    await expect(signedIn(page, head.email)).toBeVisible()
    await expect(page).not.toHaveURL(/\/login/)
  })

  test('an account signed in to the portal is signed in to the panel, with no form', async ({
    page,
    accounts,
    tenants,
  }) => {
    const head = await accounts.create()
    const tenant = await tenants.create({ headEmail: head.email })
    await signInToPortal(page, head.email, head.password)

    await page.goto(panelUrl(`/${tenant.slug}/settings/team`))

    await expect(page.getByRole('link', { name: 'Invite to the team' })).toBeVisible()
    await expect(page).not.toHaveURL(/\/login/)
  })

  // An account in the team of a convention finds the panel from the portal's header, on a phone
  // too; an account in no team has nothing there, and is shown no way to it.
  test(
    "the portal's header leads an org to the panel, and shows no such link to an account in no team",
    { tag: '@mobile' },
    async ({ page, newContext, accounts, tenants }) => {
      const head = await accounts.create()
      const tenant = await tenants.create({ headEmail: head.email })
      await signInToPortal(page, head.email, head.password)
      await page.goto(portalUrl('/'))

      await page.getByRole('banner').getByRole('link', { name: 'Organizer panel' }).click()

      // The panel opens signed in: only a signed-in account is led on to its convention.
      await expect(page).toHaveURL(new RegExp(`^${panelUrl(`/${tenant.slug}`)}(/|$)`))

      const attendee = await accounts.create()
      const other = await (await newContext()).newPage()
      // The header knows the account is in no team once its memberships have answered.
      const memberships = other.waitForResponse(
        (response) => new URL(response.url()).pathname === '/me/memberships',
      )
      await signInToPortal(other, attendee.email, attendee.password)
      await memberships
      await expect(other.getByRole('banner').getByRole('link', { name: 'Account' })).toBeVisible()
      await expect(
        other.getByRole('banner').getByRole('link', { name: 'Organizer panel' }),
      ).toHaveCount(0)
    },
  )

  test('signing out of the portal signs the panel out, at its next request', async ({
    page,
    accounts,
    tenants,
  }) => {
    const { team } = await signedInHead({ page, accounts, tenants })
    const portal = await page.context().newPage()
    await portal.goto(portalUrl('/account'))

    await signOutOfPortal(portal)
    await page.goto(team)

    await expect(page).toHaveURL(/\/login/)
  })

  // The two applications hold one refresh cookie and no lock in common, each origin its own: both
  // may spend the same refresh token at once, and both stay signed in.
  test('a tab of the panel and a tab of the portal refreshing together both stay signed in', async ({
    page,
    accounts,
    tenants,
  }) => {
    const { head, team } = await signedInHead({ page, accounts, tenants })
    const portal = await page.context().newPage()
    await portal.goto(portalUrl('/account'))
    await expect(signedIn(portal, head.email)).toBeVisible()
    await expireAccess(page.context())
    // Neither refresh goes on until both are on their way, so both spend the same token.
    let waiting = 0
    let release = () => {}
    const both = new Promise<void>((resolve) => (release = resolve))
    await page.context().route('**/auth/refresh', async (route) => {
      waiting += 1
      if (waiting === 2) release()
      await both
      await route.continue()
    })

    await Promise.all([page.reload(), portal.reload()])

    await expect(page.getByRole('link', { name: 'Invite to the team' })).toBeVisible()
    await expect(signedIn(portal, head.email)).toBeVisible()
    expect(waiting).toBe(2)
    for (const tab of [page, portal]) await expect(tab).not.toHaveURL(/\/login/)
    expect(await accessCookie(page.context())).toBeDefined()

    // The session both ended with is one that still refreshes.
    await expireAccess(page.context())
    await page.goto(team)
    await expect(page.getByRole('link', { name: 'Invite to the team' })).toBeVisible()
  })

  // A sign-in is recent to the portal only when it was made in the portal: the panel's, a moment
  // ago, opens no change of the account's credentials to a page of the portal.
  test('an org fresh from the panel confirms its password again before the portal turns two-factor authentication on', async ({
    page,
    accounts,
    tenants,
  }) => {
    const { head } = await signedInHead({ page, accounts, tenants })
    await page.goto(portalUrl('/account'))
    await expect(signedIn(page, head.email)).toBeVisible()

    await page.getByRole('button', { name: 'Turn on two-factor authentication' }).click()
    // The API has answered: the portal asks for the password, and shows no factor yet.
    await expect(page.getByLabel('Your password')).toBeVisible()
    await expect(page.getByAltText('QR code for your authenticator app')).toHaveCount(0)
    await page.getByLabel('Your password').fill(head.password)
    await page.getByRole('button', { name: 'Confirm', exact: true }).click()

    await expect(page.getByAltText('QR code for your authenticator app')).toBeVisible()
  })

  // What the browser itself sends decides: a page cannot change its own Origin. The API's refusal
  // carries no CORS header, so the browser fails the request and the page reads nothing of it;
  // the refusal itself is checked in apps/api/test/portal-origin.test.ts.
  test('a page of the portal is refused a route of the panel, its head signed in', async ({
    page,
    accounts,
    tenants,
  }) => {
    const { head, tenant } = await signedInHead({ page, accounts, tenants })
    await page.goto(portalUrl('/account'))
    await expect(signedIn(page, head.email)).toBeVisible()
    const current = new URL('/tenants/current', stack.api).toString()
    const own = new URL('/me/memberships', stack.api).toString()

    const failed = page.waitForEvent(
      'requestfailed',
      (request) => request.url() === current && request.method() === 'GET',
    )
    const read = await page.evaluate(
      ([url, slug]) =>
        fetch(url!, { credentials: 'include', headers: { 'X-Tenant-Slug': slug! } }).then(
          (response) => response.ok,
          () => false,
        ),
      [current, tenant.slug],
    )
    // The same request to a route of the portal is answered: the session is there.
    const readOwn = await page.evaluate(
      (url) => fetch(url, { credentials: 'include' }).then((response) => response.ok),
      own,
    )

    await failed
    expect(read).toBe(false)
    expect(readOwn).toBe(true)
  })
})
