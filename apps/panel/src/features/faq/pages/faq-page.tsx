import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { type Question } from '@opos/contract'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PlusIcon } from 'lucide-react'
import { type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  Badge,
  Button,
  buttonVariants,
  ErrorMessage,
  LinkRow,
  Loading,
  NoPermissionView,
  PageHeader,
  PageSkeleton,
  RowLink,
  Section,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSkeleton,
} from '../../../shared/ui'
import { useEditionBySlug } from '../../editions'
import { atLeast, useCurrentTenant } from '../../tenants'
import { questionsKey, questionsOptions, updateQuestionOptions } from '../api/questions'

/**
 * The FAQ of an edition (`/editions/:editionSlug/faq`): its questions in a table, in the order the
 * edition’s page shows them, each with the start of its answer, hidden ones too
 * (docs/specs/0019-edition-faq.md, N1-N3). A member who may change them moves and hides a
 * question here and opens its own page to change it. Reading needs editionPage>=read in the
 * edition, changing editionPage=write.
 */
export function FaqPage() {
  const { t } = useLingui()
  const { editionSlug } = useParams()
  const { tenant, access, api } = useCurrentTenant()
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  usePageTitle(t`FAQ`, edition?.name ?? tenant.name)
  const level = edition ? access.edition(edition.id).editionPage : 'none'
  const canRead = atLeast(level, 'read')
  const questions = useQuery({
    ...questionsOptions(api, edition?.id ?? ''),
    enabled: canRead,
  })

  if (isPending)
    return (
      <PageSkeleton title={<Trans>FAQ</Trans>} description>
        <WhatTheFaqIs />
        <Section title={<Trans>Questions</Trans>}>
          <TableSkeleton columns={2} />
        </Section>
      </PageSkeleton>
    )
  if (isError) return <ErrorMessage error={error} />
  if (!edition || !canRead) return <NoPermissionView />

  const canWrite = atLeast(level, 'write')
  const base = `/${tenant.slug}/editions/${edition.slug}/faq`
  const held = questions.data ?? []
  return (
    <>
      <PageHeader
        title={<Trans>FAQ</Trans>}
        description={edition.name}
        actions={
          canWrite && (
            <Link to={`${base}/new`} className={buttonVariants()}>
              <PlusIcon data-icon="inline-start" />
              <Trans>New question</Trans>
            </Link>
          )
        }
      />
      <WhatTheFaqIs />
      {questions.isPending ? (
        <Section title={<Trans>Questions</Trans>}>
          <Loading>
            <TableSkeleton columns={canWrite ? 3 : 2} />
          </Loading>
        </Section>
      ) : questions.isError ? (
        <ErrorMessage error={questions.error} />
      ) : held.length === 0 ? (
        <p className="text-sm">
          <Trans>
            The edition has no questions yet. Add the first one, and the edition’s page shows the
            FAQ.
          </Trans>
        </p>
      ) : (
        <Section title={<Trans>Questions</Trans>}>
          <Table>
            <caption className="sr-only">
              <Trans>Questions of the edition’s FAQ</Trans>
            </caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="w-12">
                  <Trans context="a place in a list">No.</Trans>
                </TableHead>
                <TableHead scope="col">
                  <Trans>Question and answer</Trans>
                </TableHead>
                {canWrite && (
                  <TableHead scope="col">
                    <Trans>Actions</Trans>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {held.map((question, index) => (
                <QuestionRow
                  key={question.id}
                  editionId={edition.id}
                  question={question}
                  place={index + 1}
                  last={index === held.length - 1}
                  to={canWrite ? `${base}/${question.id}` : undefined}
                />
              ))}
            </TableBody>
          </Table>
        </Section>
      )}
    </>
  )
}

/** What the FAQ is, the fixed section above the questions, drawn the same while the page waits. */
function WhatTheFaqIs() {
  return (
    <Section title={<Trans>What the FAQ is</Trans>}>
      <p className="max-w-2xl text-sm">
        <Trans>
          The questions visitors ask, with your answers, on the edition’s page in the order of this
          list. A visitor opens each one to read its answer. While the page shows no question, it
          has no FAQ at all, and the shop links to it only once it does.
        </Trans>
      </p>
    </Section>
  )
}

/**
 * One question in the table: its place, its wording with the start of its answer, and, for a
 * member who may change it, its moves and its hiding.
 */
function QuestionRow({
  editionId,
  question,
  place,
  last,
  to,
}: {
  editionId: string
  question: Question
  place: number
  last: boolean
  to: string | undefined
}) {
  const { api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const params = { editionId, questionId: question.id }
  const update = useMutation({
    ...updateQuestionOptions(api),
    meta: { success: msg`The question is saved.` },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: questionsKey(api) }),
  })
  const action = (label: ReactNode, body: { position: number } | { hidden: boolean }) => (
    <Button
      variant="outline"
      disabled={update.isPending}
      onClick={() => update.mutate({ params, body })}
    >
      {label}
    </Button>
  )

  return (
    <LinkRow to={to}>
      <TableCell className="text-muted-foreground align-top tabular-nums">{place}</TableCell>
      <TableCell className="max-w-xl align-top whitespace-normal">
        <div className="flex flex-wrap items-center gap-2">
          {to ? (
            <RowLink to={to} className="font-semibold">
              {question.question}
            </RowLink>
          ) : (
            <span className="font-semibold">{question.question}</span>
          )}
          {question.hidden && (
            <Badge variant="outline">
              <Trans context="a question">Hidden from the page</Trans>
            </Badge>
          )}
        </div>
        <p className="text-muted-foreground mt-1 line-clamp-2 text-sm">{question.answer}</p>
      </TableCell>
      {to && (
        <TableCell className="align-top">
          <div className="flex flex-wrap gap-2">
            {place > 1 && action(<Trans>Move up</Trans>, { position: place - 1 })}
            {!last && action(<Trans>Move down</Trans>, { position: place + 1 })}
            {action(
              question.hidden ? <Trans>Show on the page</Trans> : <Trans>Hide from the page</Trans>,
              { hidden: !question.hidden },
            )}
          </div>
        </TableCell>
      )}
    </LinkRow>
  )
}
