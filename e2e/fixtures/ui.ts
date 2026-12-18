import { totp } from '@opos/db/totp'
import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page } from '@playwright/test'
import { stack } from './stack'

// Signing in through the UI, the way a person does, to the panel, the portal or the admin
// application.

/** Fills the sign-in form the page shows and waits until it leaves `/login`. */
async function submitSignIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).not.toHaveURL(/\/login/)
}

async function signIn(page: Page, url: string, email: string, password: string) {
  await page.goto(url)
  await submitSignIn(page, email, password)
}

export const panelUrl = (path = '/') => new URL(path, stack.panel).toString()
export const portalUrl = (path = '/') => new URL(path, stack.portal).toString()
export const adminUrl = (path = '/') => new URL(path, stack.admin).toString()

/** The code an authenticator app shows now for `secret`. */
export const codeFor = (secret: string) => totp(secret, Date.now())

/**
 * Signs in to the admin application: email and password on `/login`, then the code on its own
 * screen. It waits only for the code screen to be left: what follows is the scenario's to say.
 */
export async function signInToAdmin(
  page: Page,
  account: { email: string; password: string; secret: string },
  path = '/login',
) {
  await page.goto(adminUrl(path))
  await page.getByLabel('Email', { exact: true }).fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Two-factor authentication' })).toBeVisible()
  await page.getByLabel('Code', { exact: true }).fill(codeFor(account.secret))
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).not.toHaveURL(/\/(login|auth\/mfa)/)
}

/** Signs in on the panel's `/login` and waits until it leaves the page. */
export const signInToPanel = (page: Page, email: string, password: string) =>
  signIn(page, panelUrl('/login'), email, password)

/** Signs in on the portal's `/login` and waits until it leaves the page. */
export const signInToPortal = (page: Page, email: string, password: string) =>
  signIn(page, portalUrl('/login'), email, password)

/**
 * Signs in through a link of a page that leads to the portal's `/login` and back, and waits until
 * it leaves `/login`: the page it returns to is the scenario's to wait for.
 */
export async function signInThroughLink(
  link: Locator,
  account: { email: string; password: string },
) {
  await link.click()
  await submitSignIn(link.page(), account.email, account.password)
}

/** Signs out of the portal from `/account`, which the page shows: this session ends, the others stay. */
export async function signOutOfPortal(page: Page) {
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page).toHaveURL(/\/login/)
}

/** Whether the screen is under 768 px, where the panel's sidebar is a sheet over the page. */
const isNarrow = (page: Page) => (page.viewportSize()?.width ?? Infinity) < 768

/** On a screen under 768 px the panel's sidebar is a sheet over the page: opens it. */
async function revealPanelSidebar(page: Page) {
  if (isNarrow(page)) {
    await page.getByRole('button', { name: 'Toggle Sidebar' }).click()
  }
}

/** Opens the panel's account menu at the foot of the sidebar, whose button names the signed-in address. */
export async function openPanelAccountMenu(page: Page, email: string) {
  await revealPanelSidebar(page)
  await page.getByRole('button', { name: email }).click()
}

/** Opens the panel's `/account` from the account menu. */
export async function openPanelAccountPage(page: Page, email: string) {
  await openPanelAccountMenu(page, email)
  await page.getByRole('menuitem', { name: 'Account' }).click()
  await expect(page).toHaveURL(panelUrl('/account'))
}

/** Signs out of the panel from the account menu: this session ends, the account's others stay. */
export async function signOutOfPanel(page: Page, email: string) {
  await openPanelAccountMenu(page, email)
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login/)
}

/** The switcher at the head of the panel's sidebar, which names the area that is open. */
const panelSwitcher = (page: Page) =>
  page.locator('[data-slot="sidebar-header"]').getByRole('button')

/** Opens the switcher at the head of the panel's sidebar: the editions, the convention settings, the conventions. */
export async function openPanelSwitcher(page: Page) {
  await revealPanelSidebar(page)
  await panelSwitcher(page).click()
}

/**
 * Opens an edition, the convention settings or another convention from the switcher, and waits
 * for the switch to end. The address changes before the area does, and each area mounts a switcher
 * of its own: a click on the one being left opens a menu that goes away with it.
 */
export async function switchPanelArea(page: Page, choice: string) {
  await openPanelSwitcher(page)
  await page.getByRole('menuitem', { name: choice, exact: true }).click()
  await expect(page.getByRole('menu')).toHaveCount(0)
  // Beside the page the switcher names its area; under 768 px it left with the sheet it sits in.
  if (!isNarrow(page)) await expect(panelSwitcher(page)).toContainText(choice)
}

/**
 * Follows a link the panel's menu keeps in a folder, opening the folder first when it is closed.
 * `menu` is the menu of the area, the navigation named after the edition or the convention.
 */
export async function followFolderLink(menu: Locator, folder: string, link: string) {
  await revealPanelSidebar(menu.page())
  const opener = menu.getByRole('button', { name: folder, exact: true })
  if ((await opener.getAttribute('aria-expanded')) !== 'true') await opener.click()
  await expect(opener).toHaveAttribute('aria-expanded', 'true')
  await menu.getByRole('link', { name: link, exact: true }).click()
}

/**
 * The notification of a write's outcome holding `text`: success, a warning for a refusal or an
 * error for a failure. Several can show at once, so the text picks one.
 */
export const notification = (
  page: Page,
  type: 'success' | 'warning' | 'error',
  text: string | RegExp,
) =>
  page
    .getByRole('region', { name: 'Notifications' })
    .locator(`[data-slot="toast"][data-type="${type}"]`)
    .filter({ hasText: text })

/**
 * The page as it stands meets WCAG 2.1 AA, as far as a machine can tell
 * (docs/specs/0004-checkout-and-orders.md, Q2).
 */
export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(
    violations.map(
      (violation) =>
        `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`,
    ),
  ).toEqual([])
}

const AGE_BAND_NAMES = { child: 'Child', teen: 'Teen', adult: 'Adult', senior: 'Senior' } as const

/** An age band of the portal's checkout: one radio button of the group, by the band's name. */
export const ageBandChoice = (page: Page, band: keyof typeof AGE_BAND_NAMES) =>
  page
    .getByRole('radiogroup', { name: 'Age band' })
    .getByRole('radio', { name: new RegExp(`^${AGE_BAND_NAMES[band]}\\b`) })

/**
 * Types a wall time, `YYYY-MM-DDTHH:mm` or a day `YYYY-MM-DD`, into a date field of the panel as a
 * person does: into its first segment, digit by digit, in the order English writes a date, day
 * first, each segment passing on to the next once full.
 */
export async function typeDate(scope: Page | Locator, name: string, value: string) {
  const [day = '', time = ''] = value.split('T')
  const [year, month, date] = day.split('-')
  const field = scope.getByRole('group', { name, exact: true })
  await field.getByRole('spinbutton').first().click()
  await field.page().keyboard.type(`${date}${month}${year}${time.replace(':', '')}`)
}
