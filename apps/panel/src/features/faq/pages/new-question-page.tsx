import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  ErrorMessage,
  FormSkeleton,
  PageSkeleton,
  NoPermissionView,
  PageHeader,
  Section,
} from '../../../shared/ui'
import { useEditionBySlug } from '../../editions'
import { atLeast, useCurrentTenant } from '../../tenants'
import { createQuestionOptions, questionsKey } from '../api/questions'
import { QuestionForm } from '../components/question-form'

/**
 * A new question of an edition’s FAQ (`/editions/:editionSlug/faq/new`), for a member with
 * editionPage=write in the edition. It takes the last place of the questions, and the member is
 * led to its own page (docs/specs/0019-edition-faq.md, Q3, N3).
 */
export function NewQuestionPage() {
  const { t } = useLingui()
  const { editionSlug } = useParams()
  const { tenant, access, api } = useCurrentTenant()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  usePageTitle(t`New question`, edition?.name ?? tenant.name)
  const list = `/${tenant.slug}/editions/${editionSlug ?? ''}/faq`
  const create = useMutation({
    ...createQuestionOptions(api),
    meta: { success: msg`The question is added.` },
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: questionsKey(api) })
      void navigate(`${list}/${created.id}`, { replace: true })
    },
  })

  // The way back needs no data: the wait draws it as the page does.
  const back = (
    <p className="text-sm">
      <Link to={list} className="text-primary underline">
        <Trans>All questions</Trans>
      </Link>
    </p>
  )
  const waiting = (
    <PageSkeleton title={<Trans>New question</Trans>} description>
      {back}
      <Section title={<Trans>Question and answer</Trans>}>
        <FormSkeleton fields={2} />
      </Section>
    </PageSkeleton>
  )
  if (isPending) return waiting
  if (isError) return <ErrorMessage error={error} />
  if (!edition || !atLeast(access.edition(edition.id).editionPage, 'write')) {
    return <NoPermissionView />
  }

  const editionId = edition.id
  return (
    <>
      <PageHeader title={<Trans>New question</Trans>} description={edition.name} />
      {back}
      <Section title={<Trans>Question and answer</Trans>}>
        <QuestionForm
          initial={{ question: '', answer: '' }}
          pending={create.isPending}
          submitLabel={<Trans>Add the question</Trans>}
          onSubmit={(body) => create.mutate({ params: { editionId }, body })}
        />
      </Section>
    </>
  )
}
