import { i18n } from '@lingui/core'
import { ORPCError } from '@orpc/client'
import { QueryClient } from '@tanstack/react-query'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { type Levels } from '../../../../test/tenant'
import { VerificationLinkSection } from './verification-link-section'

const state = vi.hoisted<Partial<Levels>>(() => ({ tickets: 'none' }))
const read = vi.hoisted(() => vi.fn())
const issue = vi.hoisted(() => vi.fn())
const end = vi.hoisted(() => vi.fn())
const writeText = vi.hoisted(() => vi.fn())

vi.mock('../../tenants', async () =>
  (await import('../../../../test/tenant')).tenantsMock({ access: state }),
)
vi.mock('../api/shop', () => ({
  verificationLinkOptions: (_: unknown, editionId: string) => ({
    queryKey: ['shop', 'verification-link', editionId],
    queryFn: read,
  }),
  issueVerificationLinkOptions: () => ({ mutationFn: issue }),
  endVerificationLinkOptions: () => ({ mutationFn: end }),
  shopKey: () => ['shop'],
}))

const met = { 'seller-details': true, 'shop-terms': true, 'privacy-policy': true }
const none = { opens: false, expiresAt: null, conditions: met }
const opening = { opens: true, expiresAt: '2027-06-15T08:00:00.000Z', conditions: met }
const issued = {
  link: 'https://opos.test/verify#secret-token',
  expiresAt: '2027-06-15T08:00:00.000Z',
}

const sectionOf = (editionId: string, shopOpen = false) => (
  <VerificationLinkSection
    editionId={editionId}
    shopOpen={shopOpen}
    canWrite={state.tickets === 'write'}
  />
)

const view = (shopOpen = false) =>
  renderWithProviders(sectionOf('edition-2026', shopOpen), {
    url: '/convention-a/editions/2026/shop',
    path: '/:tenantSlug/editions/:editionSlug/shop',
    client: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  })

const section = async () => {
  // Once it is read: the section a wait shows is another element.
  const heading = await screen.findByRole('heading', { name: 'What a verification link needs' })
  return within(heading.closest('section')!)
}

/** The conditions as the section lists them: what each asks for, and whether it holds. */
const conditions = (scope: Awaited<ReturnType<typeof section>>) =>
  within(scope.getByRole('list', { name: 'What a verification link needs' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent)

let user: ReturnType<typeof userEvent.setup>

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  // Set up first: user-event installs a clipboard of its own, which the stub below replaces.
  user = userEvent.setup()
  state.tickets = 'none'
  read.mockReset().mockResolvedValue(none)
  issue.mockReset().mockResolvedValue(issued)
  end.mockReset().mockResolvedValue(undefined)
  writeText.mockReset().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
})

afterEach(cleanup)

// docs/specs/0030-shop-verification-link.md, N1-N3.
describe('VerificationLinkSection', () => {
  it('is no part of a shop that is open: no link can be issued then', () => {
    state.tickets = 'write'
    view(true)

    expect(screen.queryByRole('heading', { name: 'Verification link' })).toBeNull()
    expect(read).not.toHaveBeenCalled()
  })

  it('shows who reads the tickets whether a link opens and each condition, and no button', async () => {
    state.tickets = 'read'
    read.mockResolvedValue({
      opens: true,
      expiresAt: '2027-06-15T08:00:00.000Z',
      conditions: { ...met, 'shop-terms': false },
    })
    view()
    const scope = await section()

    expect(await scope.findByText(/opens until at 2027-06-15T08:00:00.000Z/)).toBeDefined()
    expect(conditions(scope)).toEqual([
      'The seller’s details of the convention are complete.Met',
      'The shop terms have a published version.Missing',
      'The privacy policy has a published version.Met',
    ])
    expect(scope.queryByRole('button')).toBeNull()
  })

  it('says that the shop has no link, and issues one at once, showing it once with a copy button', async () => {
    state.tickets = 'write'
    view()
    const scope = await section()
    expect(await scope.findByText('The shop has no verification link.')).toBeDefined()
    read.mockResolvedValue(opening)

    await user.click(scope.getByRole('button', { name: 'Issue a verification link' }))

    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(await scope.findByDisplayValue('https://opos.test/verify#secret-token')).toBeDefined()
    // A first issue is not a replacement: the API refuses it while a link opens.
    expect(issue.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: { replace: false },
    })
    expect(scope.getByText(/will not be shown again/)).toBeDefined()
    expect(scope.getByText(/Whoever holds it sees the shop/)).toBeDefined()

    await user.click(scope.getByRole('button', { name: 'Copy the link' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(issued.link))
    expect(await scope.findByRole('button', { name: 'Copied' })).toBeDefined()
  })

  // A status read before the issue says nothing of the new link, even one read in the same
  // millisecond: the clock stands still here, so every read and the issue share one.
  it('keeps the new link when the status read before it shares its millisecond', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-15T12:00:00.000Z'))
    state.tickets = 'write'
    view()
    const scope = await section()
    await scope.findByText('The shop has no verification link.')
    // The read after the issue takes its time: the section renders first with the one before.
    read.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(opening), 50)))

    await user.click(scope.getByRole('button', { name: 'Issue a verification link' }))

    expect(await scope.findByDisplayValue(issued.link)).toBeDefined()
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(scope.getByDisplayValue(issued.link)).toBeDefined()
    expect(scope.getByRole('button', { name: 'Copy the link' })).toBeDefined()
  })

  it('shows the link no more once the section is read again', async () => {
    state.tickets = 'write'
    const { unmount } = view()
    const scope = await section()
    read.mockResolvedValue(opening)
    await user.click(await scope.findByRole('button', { name: 'Issue a verification link' }))
    await scope.findByDisplayValue(issued.link)
    unmount()
    read.mockResolvedValue(opening)
    view()

    const again = await section()
    expect(await again.findByText(/opens until at 2027-06-15T08:00:00.000Z/)).toBeDefined()
    expect(again.queryByDisplayValue(issued.link)).toBeNull()
  })

  it('asks in a modal before issuing a new link while the shop has one, and before ending it', async () => {
    state.tickets = 'write'
    read.mockResolvedValue(opening)
    view()
    const scope = await section()

    await user.click(await scope.findByRole('button', { name: 'Issue a new link' }))
    let dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/The link now in use stops working/)).toBeDefined()
    expect(within(dialog).getByText(/This action cannot be undone/)).toBeDefined()
    expect(issue).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Issue a new link' }))
    expect(await scope.findByDisplayValue(issued.link)).toBeDefined()
    expect(issue).toHaveBeenCalledTimes(1)
    // What the modal confirmed is a replacement.
    expect(issue.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: { replace: true },
    })
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

    await user.click(scope.getByRole('button', { name: 'End the link' }))
    dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/Whoever was handed the link loses it/)).toBeDefined()
    expect(end).not.toHaveBeenCalled()
    read.mockResolvedValue(none)
    await user.click(within(dialog).getByRole('button', { name: 'End the link' }))

    await waitFor(() => expect(end).toHaveBeenCalledTimes(1))
    expect(end.mock.calls[0]?.[0]).toEqual({ params: { editionId: 'edition-2026' } })
    expect(await scope.findByText('The shop has no verification link.')).toBeDefined()
    expect(scope.queryByDisplayValue(issued.link)).toBeNull()
  })

  it('warns that the shop under a link that opens lacks a condition, and names it', async () => {
    state.tickets = 'read'
    read.mockResolvedValue({
      ...opening,
      conditions: { ...met, 'seller-details': false, 'privacy-policy': false },
    })
    view()
    const scope = await section()

    const warning = await scope.findByRole('status')
    expect(warning.textContent).toContain('The shop under the link lacks')
    expect(
      within(warning)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'The seller’s details of the convention are complete.',
      'The privacy policy has a published version.',
    ])
  })

  it('warns of nothing while no link opens, or while every condition holds', async () => {
    state.tickets = 'read'
    read.mockResolvedValue({ ...none, conditions: { ...met, 'shop-terms': false } })
    view()
    const scope = await section()
    await scope.findByText('The shop has no verification link.')
    expect(scope.queryByRole('status')).toBeNull()

    cleanup()
    read.mockResolvedValue(opening)
    view()
    const again = await section()
    await again.findByText(/opens until/)
    expect(again.queryByRole('status')).toBeNull()
  })

  it('reads the conditions again when issuing is refused', async () => {
    state.tickets = 'write'
    issue.mockRejectedValue(
      new ORPCError('shop.verification-not-ready', {
        status: 409,
        data: { 'shop-terms': 'missing' },
      }),
    )
    view()
    const scope = await section()
    await scope.findByText('The shop has no verification link.')
    read.mockResolvedValue({ ...none, conditions: { ...met, 'shop-terms': false } })

    await user.click(scope.getByRole('button', { name: 'Issue a verification link' }))

    await waitFor(() => expect(conditions(scope)[1]).toMatch(/Missing$/))
    expect(scope.queryByDisplayValue(issued.link)).toBeNull()
  })

  // A link another member issued since the status was read: the first issue is refused, and the
  // status read again offers the replacement behind its modal (N3).
  it('reads the status again when a first issue is refused for a link now in use, and asks before replacing', async () => {
    state.tickets = 'write'
    issue.mockRejectedValueOnce(new ORPCError('shop.verification-link-exists', { status: 409 }))
    view()
    const scope = await section()
    await scope.findByText('The shop has no verification link.')
    read.mockResolvedValue(opening)

    await user.click(scope.getByRole('button', { name: 'Issue a verification link' }))

    expect(await scope.findByRole('button', { name: 'Issue a new link' })).toBeDefined()
    expect(scope.queryByDisplayValue(issued.link)).toBeNull()
  })

  it('shows no address of another edition once the edition changes', async () => {
    state.tickets = 'write'
    const { rerender } = view()
    const scope = await section()
    read.mockResolvedValue(opening)
    await user.click(await scope.findByRole('button', { name: 'Issue a verification link' }))
    await scope.findByDisplayValue(issued.link)

    read.mockResolvedValue(none)
    rerender(sectionOf('edition-2027'))

    const other = await section()
    expect(await other.findByText('The shop has no verification link.')).toBeDefined()
    expect(other.queryByDisplayValue(issued.link)).toBeNull()
    expect(other.queryByRole('button', { name: 'Copy the link' })).toBeNull()
  })

  it('keeps the address and says that the status could not be read when its refresh fails', async () => {
    state.tickets = 'write'
    view()
    const scope = await section()
    await scope.findByText('The shop has no verification link.')
    read.mockRejectedValue(new Error('network down'))

    await user.click(scope.getByRole('button', { name: 'Issue a verification link' }))

    expect(await screen.findByRole('alert')).toBeDefined()
    expect(screen.getByDisplayValue(issued.link)).toBeDefined()
    expect(screen.getByRole('button', { name: 'Copy the link' })).toBeDefined()
  })

  // Another session ended the link, or issued its own, before the read that follows the issue:
  // that read is the first to know, and the address goes with it.
  it.each([
    ['no link opens', none],
    ['it opens until another moment', { ...opening, expiresAt: '2027-07-01T08:00:00.000Z' }],
  ])('offers no address when the read after the issue already says %s', async (_, status) => {
    state.tickets = 'write'
    view()
    const scope = await section()
    await scope.findByText('The shop has no verification link.')
    read.mockResolvedValue(status)

    await user.click(scope.getByRole('button', { name: 'Issue a verification link' }))

    await waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(scope.queryByDisplayValue(issued.link)).toBeNull())
    expect(scope.queryByRole('button', { name: 'Copy the link' })).toBeNull()
  })

  it.each([
    ['no link opens', none],
    ['it opens until another moment', { ...opening, expiresAt: '2027-07-01T08:00:00.000Z' }],
  ])('stops offering the address once a status after it says %s', async (_, status) => {
    state.tickets = 'write'
    const { client } = view()
    const scope = await section()
    await scope.findByText('The shop has no verification link.')
    read.mockResolvedValue(opening)
    await user.click(scope.getByRole('button', { name: 'Issue a verification link' }))
    await scope.findByDisplayValue(issued.link)

    // Another session ended the link, or issued its own.
    read.mockResolvedValue(status)
    await client.invalidateQueries({ queryKey: ['shop', 'verification-link', 'edition-2026'] })

    await waitFor(() => expect(scope.queryByDisplayValue(issued.link)).toBeNull())
    expect(scope.queryByRole('button', { name: 'Copy the link' })).toBeNull()

    // A refresh that fails afterwards brings back no address the server said is gone.
    read.mockRejectedValue(new Error('network down'))
    await client.invalidateQueries({ queryKey: ['shop', 'verification-link', 'edition-2026'] })

    expect(await screen.findByRole('alert')).toBeDefined()
    expect(screen.queryByDisplayValue(issued.link)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Copy the link' })).toBeNull()
  })
})
