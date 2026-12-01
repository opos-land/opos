import { Injectable } from '@nestjs/common'
import {
  type CreateQuestion,
  MAX_QUESTIONS,
  type PublicQuestion,
  type Question,
  type UpdateQuestion,
} from '@opos/contract'
import { editionQuestions } from '@opos/db'
import { and, asc, eq, isNull } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { ApiError, notFound } from '../../common/errors/api-error'
import { moved } from '../../common/order'
import { isUuid } from '../../common/uuid'
import { arrange, hiddenAt, orderOf } from '../catalog/places'

const columns = {
  id: editionQuestions.id,
  question: editionQuestions.question,
  answer: editionQuestions.answer,
  position: editionQuestions.position,
  hiddenAt: editionQuestions.hiddenAt,
}

const toQuestion = ({
  hiddenAt: hidden,
  ...row
}: Omit<Question, 'hidden'> & { hiddenAt: Date | null }): Question => ({
  ...row,
  hidden: hidden !== null,
})

/**
 * The questions of the editions of the tenant in context (docs/specs/0019-edition-faq.md); RLS
 * keeps every query inside the tenant, and every row is looked up within the edition of the path,
 * whose permission the request was checked against. A write runs under the tenant's write lock,
 * so nothing changes the count and the places it reads before it writes.
 */
@Injectable()
export class QuestionsRepository {
  constructor(private readonly context: TenantContextService) {}

  private readonly order = [asc(editionQuestions.position), asc(editionQuestions.id)]

  /** The questions of the edition in their order, hidden ones too. */
  async list(editionId: string): Promise<Question[]> {
    const rows = await this.context
      .tx()
      .select(columns)
      .from(editionQuestions)
      .where(eq(editionQuestions.editionId, editionId))
      .orderBy(...this.order)
    return rows.map(toQuestion)
  }

  /** The question, or 404; one of another edition or tenant is no question of this path. */
  async get(editionId: string, id: string): Promise<Question> {
    if (!isUuid(id)) throw notFound('question')
    const [row] = await this.context
      .tx()
      .select(columns)
      .from(editionQuestions)
      .where(and(eq(editionQuestions.editionId, editionId), eq(editionQuestions.id, id)))
    if (!row) throw notFound('question')
    return toQuestion(row)
  }

  /** A new question takes the last place of the edition's (Q3), up to the limit (Q5). */
  async create(editionId: string, values: CreateQuestion): Promise<Question> {
    const held = await orderOf(this.context.tx(), editionQuestions, editionId)
    if (held.length >= MAX_QUESTIONS) {
      throw new ApiError(409, 'question.limit-reached', 'The edition holds the most it may', {
        limit: MAX_QUESTIONS,
      })
    }
    const [row] = await this.context
      .tx()
      .insert(editionQuestions)
      .values({
        tenantId: this.context.tenant().id,
        editionId,
        question: values.question,
        answer: values.answer,
        position: held.length + 1,
      })
      .returning({ id: editionQuestions.id })
    return this.get(editionId, row!.id)
  }

  /**
   * Changes the question, moves it to the place the change names, the others making room, and
   * hides or shows it. A question hidden again keeps the moment it was first hidden at.
   */
  async update(editionId: string, id: string, changes: UpdateQuestion): Promise<Question> {
    await this.get(editionId, id)
    const { position, hidden, ...fields } = changes
    const tx = this.context.tx()
    if (Object.keys(fields).length > 0 || hidden !== undefined) {
      await tx
        .update(editionQuestions)
        .set({
          ...fields,
          ...(hidden !== undefined && { hiddenAt: hiddenAt(editionQuestions.hiddenAt, hidden) }),
        })
        .where(and(eq(editionQuestions.editionId, editionId), eq(editionQuestions.id, id)))
    }
    if (position !== undefined) {
      const order = await orderOf(tx, editionQuestions, editionId)
      await arrange(tx, editionQuestions, editionId, moved(order, id, position))
    }
    return this.get(editionId, id)
  }

  /** Deletes the question; the others close ranks. */
  async remove(editionId: string, id: string) {
    const question = await this.get(editionId, id)
    const tx = this.context.tx()
    await tx
      .delete(editionQuestions)
      .where(and(eq(editionQuestions.editionId, editionId), eq(editionQuestions.id, question.id)))
    await arrange(tx, editionQuestions, editionId, await orderOf(tx, editionQuestions, editionId))
  }

  /** The questions an edition shows, in their order, by what its page shows of them (D1). */
  async shown(editionId: string): Promise<PublicQuestion[]> {
    return this.context
      .tx()
      .select({
        id: editionQuestions.id,
        question: editionQuestions.question,
        answer: editionQuestions.answer,
      })
      .from(editionQuestions)
      .where(and(eq(editionQuestions.editionId, editionId), isNull(editionQuestions.hiddenAt)))
      .orderBy(...this.order)
  }
}
