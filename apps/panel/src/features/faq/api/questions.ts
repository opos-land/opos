import { type Api } from '../../../shared/lib/api'

// The routes of an edition’s questions (docs/specs/0019-edition-faq.md).

export const questionsOptions = (api: Api, editionId: string) =>
  api.questions.list.queryOptions({ input: { params: { editionId } } })

export const createQuestionOptions = (api: Api) => api.questions.create.mutationOptions()

export const updateQuestionOptions = (api: Api) => api.questions.update.mutationOptions()

export const removeQuestionOptions = (api: Api) => api.questions.remove.mutationOptions()

/** Every query of the questions, which each of their writes makes stale. */
export const questionsKey = (api: Api) => api.questions.key()
