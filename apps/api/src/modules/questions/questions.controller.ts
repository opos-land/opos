import { Controller } from '@nestjs/common'
import { contract } from '@opos/contract'
import { Implement, implement } from '@orpc/nest'
import { RequireEdition } from '../../common/decorators/require-edition.decorator'
import { QuestionsRepository } from './questions.repository'

/**
 * The questions of an edition's FAQ, one list in the organizers' order, behind the permission of
 * the edition's page (docs/specs/0019-edition-faq.md).
 */
@Controller()
export class QuestionsController {
  constructor(private readonly questions: QuestionsRepository) {}

  @Implement(contract.questions.list)
  @RequireEdition('editionPage', 'read')
  list() {
    return implement(contract.questions.list).handler(({ input }) =>
      this.questions.list(input.params.editionId),
    )
  }

  @Implement(contract.questions.create)
  @RequireEdition('editionPage', 'write')
  create() {
    return implement(contract.questions.create).handler(({ input }) =>
      this.questions.create(input.params.editionId, input.body),
    )
  }

  @Implement(contract.questions.update)
  @RequireEdition('editionPage', 'write')
  update() {
    return implement(contract.questions.update).handler(({ input }) =>
      this.questions.update(input.params.editionId, input.params.questionId, input.body),
    )
  }

  @Implement(contract.questions.remove)
  @RequireEdition('editionPage', 'write')
  remove() {
    return implement(contract.questions.remove).handler(({ input }) =>
      this.questions.remove(input.params.editionId, input.params.questionId),
    )
  }
}
