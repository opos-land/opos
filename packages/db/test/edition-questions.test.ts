import { describe, expect, it } from 'vitest'
import { createEdition, createTenant, inTenant, migrator } from './db'

// An edition's questions (docs/specs/0019-edition-faq.md): one list an edition, each row its
// tenant's and its edition's.

interface Place {
  tenant: string
  edition: string
}

async function place(): Promise<Place> {
  const tenant = await createTenant()
  return { tenant: tenant.id, edition: await createEdition(tenant.id) }
}

const question = async (at: Place, values: Record<string, unknown> = {}) => {
  const row = {
    tenant_id: at.tenant,
    edition_id: at.edition,
    question: 'How do I get in?',
    answer: 'Show the QR code of your order at the gate.',
    position: 1,
    ...values,
  }
  const [inserted] = await migrator<{ id: string }[]>`
    insert into edition_questions ${migrator(row)} returning id
  `
  return inserted!.id
}

describe('edition_questions', () => {
  it('belongs to an edition of its own tenant', async () => {
    const [a, b] = await Promise.all([place(), place()])

    await expect(question({ tenant: a.tenant, edition: b.edition })).rejects.toThrow(
      /edition_questions_edition_fk/,
    )
  })

  it.each([
    ['a blank wording', { question: ' ' }, /edition_questions_question/],
    ['a wording over 200 characters', { question: 'q'.repeat(201) }, /edition_questions_question/],
    ['a blank answer', { answer: ' \n ' }, /edition_questions_answer/],
    ['an answer over 2000 characters', { answer: 'a'.repeat(2001) }, /edition_questions_answer/],
    ['a place below the first', { position: 0 }, /edition_questions_position/],
  ])('refuses %s', async (_, values, constraint) => {
    await expect(question(await place(), values)).rejects.toThrow(constraint)
  })

  it('takes a wording of 200 characters and an answer of 2000', async () => {
    const at = await place()

    await question(at, { question: 'q'.repeat(200), answer: 'a'.repeat(2000) })
  })

  it('is changed, moved and hidden by the application role, never moved to another edition', async () => {
    const at = await place()
    const id = await question(at)

    await inTenant(
      at.tenant,
      (sql) => sql`
        update edition_questions
        set question = 'Can I come in costume?', answer = 'Yes.', position = 2, hidden_at = now()
        where id = ${id}
      `,
    )
    await expect(
      inTenant(at.tenant, (sql) => sql`update edition_questions set edition_id = edition_id`),
    ).rejects.toThrow(/permission denied/)
    await inTenant(at.tenant, (sql) => sql`delete from edition_questions where id = ${id}`)

    expect(await migrator`select 1 from edition_questions where id = ${id}`).toHaveLength(0)
  })

  it('goes with the edition', async () => {
    const at = await place()
    await question(at)

    await inTenant(at.tenant, (sql) => sql`delete from editions where id = ${at.edition}`)

    expect(
      await migrator`select 1 from edition_questions where edition_id = ${at.edition}`,
    ).toHaveLength(0)
  })
})
