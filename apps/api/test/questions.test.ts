import { type NestExpressApplication } from '@nestjs/platform-express'
import { MAX_QUESTIONS, type PublicQuestion, type Question } from '@opos/contract'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from './app'
import { deleteCreatedAccounts, session } from './auth'
import {
  addEdition,
  addQuestions,
  closeTenantDb,
  deleteCreatedTenants,
  setPublished,
  suspend,
  tenantWithHead,
} from './tenants'

// An edition's questions (docs/specs/0019-edition-faq.md): one list an org writes, orders and
// hides behind the permission of the edition's page, shown to everyone on a published edition's
// page. Which permission each route needs is checked in route-requirements.test.ts; these cover
// what the routes do.

type Method = 'get' | 'post' | 'patch' | 'delete'

let app: NestExpressApplication

beforeAll(async () => {
  app = await createApp()
  await app.listen(0, '127.0.0.1')
})

afterAll(async () => {
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await closeTenantDb()
  await app.close()
})

const anyone = () => request(app.getHttpServer())

/** A tenant of its own with one edition. */
async function convention() {
  const t = await tenantWithHead()
  const edition = await addEdition(t.id)
  const as = (method: Method, path: string, body?: object, at = edition) => {
    const agent = anyone()
    const req = agent[method](`/editions/${at}${path}`)
      .use(session(t.head.token))
      .set('X-Tenant-Slug', t.slug)
    return body ? req.send(body) : req
  }
  const listed = async () => (await as('get', '/questions').expect(200)).body as Question[]
  const add = async (wording: string, answer = 'An answer.') =>
    (await as('post', '/questions', { question: wording, answer }).expect(201)).body as Question
  return { t, edition, as, listed, add }
}

const wordings = (questions: { question: string }[]) => questions.map((q) => q.question)

describe("an edition's questions", () => {
  it('are added last, shown, with the answer as it was written', async () => {
    const c = await convention()
    expect(await c.listed()).toEqual([])

    const first = await c.add('How do I get in?', ' Show the code.\r\n\r\nAt the gate. ')
    await c.add('Can I come in costume?')

    expect(first).toEqual({
      id: first.id,
      question: 'How do I get in?',
      answer: 'Show the code.\n\nAt the gate.',
      position: 1,
      hidden: false,
    })
    expect((await c.listed()).map((q) => [q.question, q.position])).toEqual([
      ['How do I get in?', 1],
      ['Can I come in costume?', 2],
    ])
  })

  it('are changed, moved, hidden and shown again, and deleted, the rest closing ranks', async () => {
    const c = await convention()
    const [a, b, d] = [await c.add('A'), await c.add('B'), await c.add('D')]

    const changed = (
      await c
        .as('patch', `/questions/${b.id}`, { question: 'C', answer: 'Changed.', position: 1 })
        .expect(200)
    ).body as Question
    expect(changed).toMatchObject({ question: 'C', answer: 'Changed.', position: 1 })
    expect(wordings(await c.listed())).toEqual(['C', 'A', 'D'])

    await c.as('patch', `/questions/${a.id}`, { position: 99 }).expect(200)
    expect(wordings(await c.listed())).toEqual(['C', 'D', 'A'])

    const hidden = (await c.as('patch', `/questions/${d.id}`, { hidden: true }).expect(200))
      .body as Question
    expect(hidden).toMatchObject({ hidden: true, position: 2 })
    await c.as('patch', `/questions/${d.id}`, { hidden: false }).expect(200)
    expect((await c.listed()).map((q) => q.hidden)).toEqual([false, false, false])

    await c.as('delete', `/questions/${b.id}`).expect(204)
    expect((await c.listed()).map((q) => [q.question, q.position])).toEqual([
      ['D', 1],
      ['A', 2],
    ])
  })

  it('refuses a wording or an answer out of their bounds', async () => {
    const c = await convention()
    for (const body of [
      { question: ' ', answer: 'Yes.' },
      { question: 'q'.repeat(201), answer: 'Yes.' },
      { question: 'How?', answer: ' \n ' },
      { question: 'How?', answer: 'a'.repeat(2001) },
    ]) {
      await c.as('post', '/questions', body).expect(400)
    }
    expect(await c.listed()).toEqual([])
  })

  it('stop at the limit of an edition', async () => {
    const c = await convention()
    await addQuestions(c.t.id, c.edition, MAX_QUESTIONS)

    const res = await c
      .as('post', '/questions', { question: 'One more?', answer: 'No.' })
      .expect(409)

    expect(res.body).toMatchObject({
      code: 'question.limit-reached',
      params: { limit: MAX_QUESTIONS },
    })
    expect(await c.listed()).toHaveLength(MAX_QUESTIONS)
  })

  it('are found in the edition the path names alone', async () => {
    const c = await convention()
    const other = await addEdition(c.t.id)
    const mine = await c.add('Mine')

    for (const id of [mine.id, 'no-uuid', crypto.randomUUID()]) {
      const at = id === mine.id ? other : c.edition
      await c.as('patch', `/questions/${id}`, { hidden: true }, at).expect(404)
      await c.as('delete', `/questions/${id}`, undefined, at).expect(404)
    }
    expect(await c.listed()).toEqual([mine])
  })

  it("are none of another tenant's, whose identifiers answer as unknown", async () => {
    const [a, b] = await Promise.all([convention(), convention()])
    const theirs = await b.add('Theirs?', 'Theirs.')

    await a.as('patch', `/questions/${theirs.id}`, { hidden: true }).expect(404)
    await a.as('delete', `/questions/${theirs.id}`).expect(404)

    expect(await b.listed()).toEqual([theirs])
    expect(await a.listed()).toEqual([])
  })
})

describe("an edition's questions as everyone reads them", () => {
  const publicly = (slug: string, editionSlug: string) =>
    anyone().get(`/public/tenants/${slug}/editions/${editionSlug}/questions`)

  it('list the questions a published edition shows, by their wording and answer', async () => {
    const c = await convention()
    const first = await c.add('First?', 'Yes.')
    const hidden = await c.add('Hidden?')
    const last = await c.add('Last?', 'No.')
    await c.as('patch', `/questions/${hidden.id}`, { hidden: true }).expect(200)
    await c.as('patch', `/questions/${last.id}`, { position: 1 }).expect(200)
    const { slug } = (await c.as('get', '').expect(200)).body as { slug: string }
    await publicly(c.t.slug, slug).expect(404)
    await setPublished(c.edition, true)

    const shown = (await publicly(c.t.slug, slug).expect(200)).body as PublicQuestion[]

    expect(shown).toEqual([
      { id: last.id, question: 'Last?', answer: 'No.' },
      { id: first.id, question: 'First?', answer: 'Yes.' },
    ])

    // Another convention's address answers nothing of this edition.
    const other = await convention()
    await publicly(other.t.slug, slug).expect(404)

    await suspend(c.t.id)
    await publicly(c.t.slug, slug).expect(404)
  })

  it('answer an empty list for an edition that shows none', async () => {
    const c = await convention()
    const hidden = await c.add('Hidden?')
    await c.as('patch', `/questions/${hidden.id}`, { hidden: true }).expect(200)
    const { slug } = (await c.as('get', '').expect(200)).body as { slug: string }
    await setPublished(c.edition, true)

    expect((await publicly(c.t.slug, slug).expect(200)).body).toEqual([])
  })
})
