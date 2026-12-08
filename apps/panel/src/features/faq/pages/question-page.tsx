import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  Badge,
  Button,
  ErrorMessage,
  IrreversibleAction,
  FormSkeleton,
  PageSkeleton,
  NoPermissionView,
  NotFoundView,
  PageHeader,
  Section,
} from '../../../shared/ui'
import { useEditionBySlug } from '../../editions'
import { atLeast, useCurrentTenant } from '../../tenants'
import {
  questionsKey,
  questionsOptions,
  removeQuestionOptions,
  updateQuestionOptions,
} from '../api/questions'
import { QuestionForm } from '../components/question-form'

/**
 * One question of an edition’s FAQ (`/editions/:editionSlug/faq/:questionId`), for a member with
 * editionPage=write in the edition: its wording and answer, whether the edition’s page shows it,
 * and its deletion (docs/specs/0019-edition-faq.md, Q2, Q4, N3). Its place among the questions is
 * changed in the list.
 */
export function QuestionPage() {
  const { t } = useLingui()
  const { editionSlug, questionId } = useParams()
  const { tenant, access, api } = useCurrentTenant()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  const canWrite = edition ? atLeast(access.edition(edition.id).editionPage, 'write') : false
  const questions = useQuery({
    ...questionsOptions(api, edition?.id ?? ''),
    enabled: canWrite,
  })
  const question = questions.data?.find((entry) => entry.id === questionId)
  usePageTitle(question?.question ?? t`FAQ`, edition?.name ?? tenant.name)
  const list = `/${tenant.slug}/editions/${editionSlug ?? ''}/faq`
  const wording = question?.question ?? ''

  const refresh = () => queryClient.invalidateQueries({ queryKey: questionsKey(api) })
  const update = useMutation({
    ...updateQuestionOptions(api),
    meta: { success: msg`The question is saved.` },
    onSuccess: refresh,
  })
  const remove = useMutation({
    ...removeQuestionOptions(api),
    meta: { success: msg`The question “${wording}” is deleted.` },
    onSuccess: async () => {
      await refresh()
      void navigate(list, { replace: true })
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
    <PageSkeleton description>
      {back}
      <Section title={<Trans>Question and answer</Trans>}>
        <FormSkeleton fields={2} />
      </Section>
    </PageSkeleton>
  )
  if (isPending) return waiting
  if (isError) return <ErrorMessage error={error} />
  if (!edition || !canWrite) return <NoPermissionView />
  if (questions.isPending) return waiting
  if (questions.isError) return <ErrorMessage error={questions.error} />
  if (!question) return <NotFoundView />

  const params = { editionId: edition.id, questionId: question.id }
  return (
    <>
      <PageHeader title={question.question} description={edition.name} />
      {back}
      <Section title={<Trans>Question and answer</Trans>}>
        <QuestionForm
          key={`${question.question}\n${question.answer}`}
          initial={{ question: question.question, answer: question.answer }}
          pending={update.isPending}
          submitLabel={<Trans>Save the question</Trans>}
          onSubmit={(body) => update.mutate({ params, body })}
        />
      </Section>
      <Section title={<Trans>On the edition’s page</Trans>}>
        <div className="flex flex-wrap items-center gap-3">
          {question.hidden ? (
            <Badge variant="outline">
              <Trans context="a question">Hidden from the page</Trans>
            </Badge>
          ) : (
            <Badge variant="secondary">
              <Trans context="a question">Shown on the page</Trans>
            </Badge>
          )}
          <Button
            variant="outline"
            disabled={update.isPending}
            onClick={() => update.mutate({ params, body: { hidden: !question.hidden } })}
          >
            {question.hidden ? <Trans>Show on the page</Trans> : <Trans>Hide from the page</Trans>}
          </Button>
        </div>
        <p className="text-muted-foreground max-w-2xl text-sm">
          <Trans>
            A hidden question stays here as it is, and visitors do not see it. While the edition’s
            page shows no question, it has no FAQ at all.
          </Trans>
        </p>
      </Section>
      <Section title={<Trans>Delete the question</Trans>}>
        <p className="text-sm">
          <Trans>
            Deleting a question cannot be undone. To take it off the page for a while, hide it
            instead.
          </Trans>
        </p>
        <div>
          <IrreversibleAction
            label={<Trans>Delete the question</Trans>}
            title={<Trans>Delete the question “{wording}”?</Trans>}
            action={<Trans>Delete the question</Trans>}
            onConfirm={() => remove.mutateAsync({ params })}
          >
            <Trans>
              The edition’s page stops showing it and its answer. This cannot be undone.
            </Trans>
          </IrreversibleAction>
        </div>
      </Section>
    </>
  )
}
