import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FaqPage } from './faq-page'

// docs/specs/0019-edition-faq.md, N1-N3.

const state = vi.hoisted(() => ({ editionPage: 'write', pending: false }))
const readQuestions = vi.hoisted(() => vi.fn())
const updateQuestion = vi.hoisted(() =>
  vi.fn<(variables: { params: object; body: object }) => Promise<object>>(),
)

vi.mock('../../tenants', () => ({
  atLeast: (held: string, needed: string) =>
    ['none', 'read', 'write'].indexOf(held) >= ['none', 'read', 'write'].indexOf(needed),
  useCurrentTenant: () => ({
    tenant: { slug: 'convention-a', name: 'Convention A' },
    access: {
      edition: () => ({
        program: 'none',
        websiteContent: 'none',
        editionPage: state.editionPage,
        tickets: 'none',
      }),
    },
    api: {},
  }),
}))
vi.mock('../../editions', () => ({
  useEditionBySlug: () => ({
    isPending: state.pending,
    isError: false,
    error: null,
    edition: state.pending ? undefined : { id: 'edition-2026', slug: '2026', name: 'Edition 2026' },
  }),
}))
vi.mock('../api/questions', () => ({
  questionsOptions: () => ({ queryKey: ['questions', 'list'], queryFn: readQuestions }),
  updateQuestionOptions: () => ({ mutationFn: updateQuestion }),
  questionsKey: () => ['questions'],
}))

const base = '/convention-a/editions/2026/faq'

const questions = [
  {
    id: 'q1',
    question: 'How do I get in?',
    answer: 'Show the code.\n\nAt the gate.',
    position: 1,
    hidden: false,
  },
  { id: 'q2', question: 'Can I come in costume?', answer: 'Yes.', position: 2, hidden: true },
  {
    id: 'q3',
    question: 'Where is the cloakroom?',
    answer: 'Downstairs.',
    position: 3,
    hidden: false,
  },
]

const tree = () => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <I18nProvider i18n={i18n}>
      <MemoryRouter initialEntries={[base]}>
        <Routes>
          <Route path="/:tenantSlug/editions/:editionSlug/faq" element={<FaqPage />} />
        </Routes>
      </MemoryRouter>
    </I18nProvider>
  </QueryClientProvider>
)

const view = () => render(tree())

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  state.editionPage = 'write'
  state.pending = false
  readQuestions.mockResolvedValue(questions)
  updateQuestion.mockResolvedValue({})
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const rows = async () => {
  const table = await screen.findByRole('table')
  return within(table).getAllByRole('row').slice(1)
}

describe('the FAQ of an edition', () => {
  it('draws its fixed section for real while the edition loads, then the same sections', async () => {
    state.pending = true
    const { rerender } = view()

    expect(screen.getByRole('heading', { name: 'FAQ', level: 1 })).toBeDefined()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByText(/The questions visitors ask, with your answers/)).toBeDefined()
    const names = () =>
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    expect(names()).toEqual(['What the FAQ is', 'Questions'])
    expect(screen.queryByRole('link', { name: 'New question' })).toBeNull()

    state.pending = false
    rerender(tree())
    await screen.findByRole('table')
    expect(names()).toEqual(['What the FAQ is', 'Questions'])
  })

  it('lists its questions in their order, each with the start of its answer, hidden ones marked', async () => {
    view()

    const listed = await rows()
    expect(listed.map((row) => within(row).getByRole('link').textContent)).toEqual([
      'How do I get in?',
      'Can I come in costume?',
      'Where is the cloakroom?',
    ])
    expect(within(listed[0]!).getByText(/Show the code\./)).toBeDefined()
    expect(within(listed[1]!).getByText('Hidden from the page')).toBeDefined()
    expect(within(listed[0]!).queryByText('Hidden from the page')).toBeNull()
    expect(within(listed[0]!).getByRole('link').getAttribute('href')).toBe(`${base}/q1`)
    expect(screen.getByRole('link', { name: 'New question' }).getAttribute('href')).toBe(
      `${base}/new`,
    )
  })

  it('moves a question up and down, the first and the last no further', async () => {
    const user = userEvent.setup()
    view()

    const [first, second, last] = await rows()
    expect(within(first!).queryByRole('button', { name: 'Move up' })).toBeNull()
    expect(within(last!).queryByRole('button', { name: 'Move down' })).toBeNull()
    await user.click(within(second!).getByRole('button', { name: 'Move up' }))
    await waitFor(() => expect(updateQuestion).toHaveBeenCalledTimes(1))
    await user.click(within(second!).getByRole('button', { name: 'Move down' }))

    await waitFor(() => expect(updateQuestion).toHaveBeenCalledTimes(2))
    expect(updateQuestion.mock.calls.map((call) => call[0])).toEqual([
      { params: { editionId: 'edition-2026', questionId: 'q2' }, body: { position: 1 } },
      { params: { editionId: 'edition-2026', questionId: 'q2' }, body: { position: 3 } },
    ])
  })

  it('hides a shown question and shows a hidden one again', async () => {
    const user = userEvent.setup()
    view()

    const [first, second] = await rows()
    await user.click(within(first!).getByRole('button', { name: 'Hide from the page' }))
    await waitFor(() => expect(updateQuestion).toHaveBeenCalledTimes(1))
    await user.click(within(second!).getByRole('button', { name: 'Show on the page' }))

    await waitFor(() => expect(updateQuestion).toHaveBeenCalledTimes(2))
    expect(updateQuestion.mock.calls.map((call) => call[0].body)).toEqual([
      { hidden: true },
      { hidden: false },
    ])
  })

  it('says when there is no question, and that the page shows no FAQ until there is', async () => {
    readQuestions.mockResolvedValue([])
    view()

    expect(await screen.findByText(/The edition has no questions yet/)).toBeDefined()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows a member who only reads it the questions, with no links and no actions', async () => {
    state.editionPage = 'read'
    view()

    const listed = await rows()
    expect(listed).toHaveLength(3)
    expect(screen.queryByRole('link', { name: 'New question' })).toBeNull()
    expect(within(listed[0]!).queryByRole('link')).toBeNull()
    expect(within(listed[1]!).queryByRole('button')).toBeNull()
  })

  it('is no page for a member without the edition page', async () => {
    state.editionPage = 'none'
    view()

    expect(await screen.findByRole('heading', { name: 'No permissions' })).toBeDefined()
    expect(readQuestions).not.toHaveBeenCalled()
  })
})
