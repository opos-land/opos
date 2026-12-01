import { Module } from '@nestjs/common'
import { QuestionsController } from './questions.controller'
import { QuestionsRepository } from './questions.repository'

/** An edition's questions (docs/specs/0019-edition-faq.md). */
@Module({
  controllers: [QuestionsController],
  providers: [QuestionsRepository],
  // The public route reads the questions an edition shows.
  exports: [QuestionsRepository],
})
export class QuestionsModule {}
