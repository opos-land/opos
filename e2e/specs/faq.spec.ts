import { type Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { notification, panelUrl, portalUrl, signInToPanel } from '../fixtures/ui'

// An edition's FAQ (docs/specs/0019-edition-faq.md): an org who holds the edition's page of an
// edition alone writes its questions in the panel, and a visitor opens them on the edition's
// page. An edition that shows no question has no FAQ there.

const menu = (page: Page, edition: string) => page.getByRole('navigation', { name: edition })

test("an org writes an edition's questions, and a visitor opens them on its page", async ({
  page,
  newContext,
  accounts,
  tenants,
}) => {
  const head = await accounts.create()
  const org = await accounts.create()
  const tenant = await tenants.create({ headEmail: head.email })
  const edition = await tenants.addEdition(tenant.id, {
    name: `Answers ${tenant.slug}`,
    isActive: true,
    isPublished: true,
  })
  const membership = await tenants.addOrg(tenant.id, org.id)
  await tenants.addEditionAccess(tenant.id, membership, edition.id, { editionPage: 'write' })
  const editionPage = portalUrl(`/${tenant.slug}/${edition.slug}`)

  // With no question the edition's page has no FAQ, and no link to it.
  await page.goto(editionPage)
  await expect(page.getByRole('heading', { name: edition.name, level: 1 })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Frequently asked questions' })).toHaveCount(0)
  await expect(
    page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Questions' }),
  ).toHaveCount(0)

  // The FAQ stands in the folder of the edition's page, after the partners.
  await signInToPanel(page, org.email, org.password)
  await page.goto(panelUrl(`/${tenant.slug}/editions/${edition.slug}`))
  const editionMenu = menu(page, edition.name)
  await editionMenu.getByRole('button', { name: 'Edition page' }).click()
  await editionMenu.getByRole('link', { name: 'FAQ' }).click()
  await expect(page.getByText(/The edition has no questions yet/)).toBeVisible()

  // A question on a page of its own, with an answer in two paragraphs and an address in it.
  await page.getByRole('link', { name: 'New question' }).click()
  await page.getByRole('textbox', { name: 'Question', exact: true }).fill('How do I get in?')
  await page
    .getByRole('textbox', { name: 'Answer', exact: true })
    .fill('Show the QR code of your order at the gate.\n\nThe rules are at https://rules.example.')
  await page.getByRole('button', { name: 'Add the question' }).click()
  await expect(notification(page, 'success', 'The question is added.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'How do I get in?', level: 1 })).toBeVisible()

  // A second one, hidden from the page from the list.
  await page.getByRole('link', { name: 'All questions' }).click()
  await page.getByRole('link', { name: 'New question' }).click()
  await page.getByRole('textbox', { name: 'Question', exact: true }).fill('Is there a cloakroom?')
  await page.getByRole('textbox', { name: 'Answer', exact: true }).fill('Not yet.')
  await page.getByRole('button', { name: 'Add the question' }).click()
  await expect(page.getByRole('heading', { name: 'Is there a cloakroom?', level: 1 })).toBeVisible()
  await page.getByRole('link', { name: 'All questions' }).click()
  const rows = page.getByRole('table', { name: 'Questions of the edition’s FAQ' }).getByRole('row')
  await rows.nth(2).getByRole('button', { name: 'Hide from the page' }).click()
  await expect(rows.nth(2).getByText('Hidden from the page')).toBeVisible()

  // A visitor opens the shown question on the edition's page; the hidden one is not there.
  const visitor = await (await newContext()).newPage()
  await visitor.goto(editionPage)
  const faq = visitor.getByRole('region', { name: 'Frequently asked questions' })
  await expect(faq.getByText('Is there a cloakroom?')).toHaveCount(0)
  await expect(faq.getByText('Show the QR code of your order at the gate.')).toBeHidden()
  await faq.getByText('How do I get in?').click()
  await expect(faq.getByText('Show the QR code of your order at the gate.')).toBeVisible()
  const rules = faq.getByRole('link', { name: 'https://rules.example' })
  await expect(rules).toHaveAttribute('href', 'https://rules.example')
  await expect(rules).toHaveAttribute('target', '_blank')
  await expect(
    visitor
      .getByRole('navigation', { name: 'On this page' })
      .getByRole('link', { name: 'Questions' }),
  ).toHaveAttribute('href', '#questions')
})
