import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NewQuestionPage } from './new-question-page'
import { QuestionPage } from './question-page'

// docs/specs/0019-edition-faq.md, Q2 and N3.

const state = vi.hoisted(() => ({ editionPage: 'write' }))
const editionWait = vi.hoisted(() => ({ pending: false }))
const readQuestions = vi.hoisted(() => vi.fn())
const createQuestion = vi.hoisted(() => vi.fn())
const updateQuestion = vi.hoisted(() => vi.fn())
const removeQuestion = vi.hoisted(() => vi.fn())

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
    isPending: editionWait.pending,
    isError: false,
    error: null,
    edition: { id: 'edition-2026', slug: '2026', name: 'Edition 2026' },
  }),
}))
vi.mock('../api/questions', () => ({
  questionsOptions: () => ({ queryKey: ['questions', 'list'], queryFn: readQuestions }),
  createQuestionOptions: () => ({ mutationFn: createQuestion }),
  updateQuestionOptions: () => ({ mutationFn: updateQuestion }),
  removeQuestionOptions: () => ({ mutationFn: removeQuestion }),
  questionsKey: () => ['questions'],
}))

const base = '/convention-a/editions/2026/faq'

const view = (path: string) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider i18n={i18n}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/:tenantSlug/editions/:editionSlug/faq" element={<p>the list</p>} />
            <Route
              path="/:tenantSlug/editions/:editionSlug/faq/new"
              element={<NewQuestionPage />}
            />
            <Route
              path="/:tenantSlug/editions/:editionSlug/faq/:questionId"
              element={<QuestionPage />}
            />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  )

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  state.editionPage = 'write'
  readQuestions.mockResolvedValue([
    {
      id: 'q1',
      question: 'How do I get in?',
      answer: 'Show the code.',
      position: 1,
      hidden: false,
    },
  ])
  createQuestion.mockResolvedValue({
    id: 'q2',
    question: 'Can I come in costume?',
    answer: 'Yes.',
    position: 2,
    hidden: false,
  })
  updateQuestion.mockResolvedValue({})
  removeQuestion.mockResolvedValue(undefined)
})

afterEach(() => {
  editionWait.pending = false
  cleanup()
  vi.clearAllMocks()
})

describe('a new question', () => {
  it('is added with its wording and answer, and leads to its own page', async () => {
    const user = userEvent.setup()
    view(`${base}/new`)

    await user.type(await screen.findByLabelText('Question'), ' Can I come in costume? ')
    await user.type(screen.getByLabelText('Answer'), 'Yes.{Enter}{Enter}Mind the props.')
    expect(screen.getByText('21 of 2000 characters')).toBeDefined()
    // docs/specs/0019-edition-faq.md, A2: both kinds of web address become links.
    expect(screen.getByText(/starting with https:\/\/ or http:\/\/ becomes a link/)).toBeDefined()
    // Once added, the list holds it, and its own page finds it there.
    readQuestions.mockResolvedValue([
      { id: 'q2', question: 'Can I come in costume?', answer: 'Yes.', position: 2, hidden: false },
    ])
    await user.click(screen.getByRole('button', { name: 'Add the question' }))

    await waitFor(() => expect(createQuestion).toHaveBeenCalled())
    expect(createQuestion.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: { question: 'Can I come in costume?', answer: 'Yes.\n\nMind the props.' },
    })
    expect(await screen.findByRole('heading', { name: 'Can I come in costume?' })).toBeDefined()
  })

  it('is not added without a wording and an answer', async () => {
    const user = userEvent.setup()
    view(`${base}/new`)

    await user.click(await screen.findByRole('button', { name: 'Add the question' }))

    expect(
      await screen.findByText('Enter a question of up to 200 characters, on one line.'),
    ).toBeDefined()
    expect(screen.getByText('Enter an answer of up to 2000 characters.')).toBeDefined()
    expect(createQuestion).not.toHaveBeenCalled()
  })

  it('is no page for a member who only reads the FAQ', async () => {
    state.editionPage = 'read'

    view(`${base}/new`)

    expect(await screen.findByRole('heading', { name: 'No permissions' })).toBeDefined()
  })
})

describe('a question', () => {
  it('is changed on its own page', async () => {
    const user = userEvent.setup()
    view(`${base}/q1`)

    const answer = await screen.findByLabelText('Answer')
    expect((answer as HTMLTextAreaElement).value).toBe('Show the code.')
    await user.clear(answer)
    await user.type(answer, 'Show the QR code.')
    await user.click(screen.getByRole('button', { name: 'Save the question' }))

    await waitFor(() => expect(updateQuestion).toHaveBeenCalled())
    expect(updateQuestion.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026', questionId: 'q1' },
      body: { question: 'How do I get in?', answer: 'Show the QR code.' },
    })
  })

  it('is hidden from the page on its own page too', async () => {
    const user = userEvent.setup()
    view(`${base}/q1`)

    await user.click(await screen.findByRole('button', { name: 'Hide from the page' }))

    await waitFor(() => expect(updateQuestion).toHaveBeenCalled())
    expect(updateQuestion.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026', questionId: 'q1' },
      body: { hidden: true },
    })
  })

  it('is deleted after a modal that names it, and leads back to the list', async () => {
    const user = userEvent.setup()
    view(`${base}/q1`)

    await user.click(await screen.findByRole('button', { name: 'Delete the question' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('Delete the question “How do I get in?”?')).toBeDefined()
    expect(within(dialog).getByText(/cannot be undone/)).toBeDefined()
    await user.click(within(dialog).getByRole('button', { name: 'Delete the question' }))

    await waitFor(() => expect(removeQuestion).toHaveBeenCalled())
    expect(removeQuestion.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026', questionId: 'q1' },
    })
    expect(await screen.findByText('the list')).toBeDefined()
  })

  it('is not found when the edition holds no question of that address', async () => {
    view(`${base}/elsewhere`)

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeDefined()
  })

  it('keeps the way back to the questions while it waits, as the loaded page has it', () => {
    readQuestions.mockReturnValue(new Promise(() => {}))
    view(`${base}/q1`)

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'All questions' }).getAttribute('href')).toBe(base)
  })

  it('keeps the way back to the questions while the edition is read, in a new page', () => {
    editionWait.pending = true
    view(`${base}/new`)

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'All questions' }).getAttribute('href')).toBe(base)
  })
})
