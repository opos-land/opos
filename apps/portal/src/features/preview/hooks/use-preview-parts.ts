import { type PreviewEdition } from '@opos/contract'
import { useQuery } from '@tanstack/react-query'
import {
  previewGettingThereOptions,
  previewPartnersOptions,
  previewQuestionsOptions,
} from '../api/preview'

/**
 * The partners, the questions and the way to the venue of an edition seen before it is public,
 * for an org with edition page read access
 * (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, W2-W3); nothing for anyone else,
 * and nothing while `enabled` says the page reads its public parts.
 */
export function usePreviewParts(
  tenantSlug: string,
  edition: PreviewEdition | undefined,
  enabled: boolean,
) {
  const reads = enabled && edition?.reads.page === true
  const editionId = edition?.id ?? ''
  const partners = useQuery({ ...previewPartnersOptions(tenantSlug, editionId), enabled: reads })
  const questions = useQuery({ ...previewQuestionsOptions(tenantSlug, editionId), enabled: reads })
  const gettingThere = useQuery({
    ...previewGettingThereOptions(tenantSlug, editionId),
    enabled: reads,
  })
  return { partners: partners.data, questions: questions.data, gettingThere: gettingThere.data }
}
