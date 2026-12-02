import { sql } from 'drizzle-orm'
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { id, timestamps } from './columns'
import { editions } from './editions'

/**
 * A question of an edition's FAQ (docs/specs/0019-edition-faq.md, Q1-Q4): its wording, the
 * organizers' answer in plain text and a place among the edition's questions. A hidden one stays
 * in the panel and is shown nowhere else. It goes with its edition.
 */
export const editionQuestions = pgTable(
  'edition_questions',
  {
    id: id(),
    tenantId: uuid().notNull(),
    editionId: uuid().notNull(),
    question: text().notNull(),
    answer: text().notNull(),
    position: integer().notNull(),
    hiddenAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index('edition_questions_tenant_edition_position_idx').on(t.tenantId, t.editionId, t.position),
    foreignKey({
      name: 'edition_questions_edition_fk',
      columns: [t.editionId, t.tenantId],
      foreignColumns: [editions.id, editions.tenantId],
    }).onDelete('cascade'),
    check('edition_questions_question', sql`char_length(btrim(${t.question})) between 1 and 200`),
    // An answer runs over several lines: one of nothing but white space is as blank as an empty one.
    check(
      'edition_questions_answer',
      sql`${t.answer} ~ '\\S' and char_length(${t.answer}) <= 2000`,
    ),
    check('edition_questions_position', sql`${t.position} >= 1`),
  ],
)
