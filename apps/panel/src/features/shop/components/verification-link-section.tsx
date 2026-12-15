import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { VERIFICATION_CONDITIONS } from '@opos/contract'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { notifyFailure } from '../../../shared/lib/notify'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  ErrorMessage,
  FormSkeleton,
  Input,
  IrreversibleAction,
  Loading,
  Section,
} from '../../../shared/ui'
import { useCurrentTenant, useTenantTime } from '../../tenants'
import {
  endVerificationLinkOptions,
  issueVerificationLinkOptions,
  shopKey,
  verificationLinkOptions,
} from '../api/shop'
import { CONDITION_LABELS } from '../model/documents'

/** A link just issued: the one time the panel holds its address, and when it was made. */
interface Issued {
  link: string
  expiresAt: string
  // How many reads of the status had succeeded once the one after the issue was done; null
  // until it is. Only a read past it says whether the link still opens.
  reads: number | null
}

/**
 * The verification link of the edition's shop (docs/specs/0030-shop-verification-link.md, N1-N3):
 * whether the shop has one and until when it opens, each condition of issuing one as met or
 * missing, a warning while a link opens and a condition no longer holds, and, with tickets=write,
 * the buttons that issue and end it. An issued link is shown once, with a button that copies it.
 * No link can be issued while the shop is open, and the section is not shown then.
 */
export function VerificationLinkSection({
  editionId,
  shopOpen,
  canWrite,
}: {
  editionId: string
  shopOpen: boolean
  canWrite: boolean
}) {
  if (shopOpen) return null
  // Keyed by the edition: the address issued for one is never held for another.
  return <LinkSection key={editionId} editionId={editionId} canWrite={canWrite} />
}

function LinkSection({ editionId, canWrite }: { editionId: string; canWrite: boolean }) {
  const { i18n } = useLingui()
  const { api } = useCurrentTenant()
  const time = useTenantTime()
  const queryClient = useQueryClient()
  const listId = useId()
  const [issued, setIssued] = useState<Issued | null>(null)
  const [copied, setCopied] = useState(false)
  const link = useQuery(verificationLinkOptions(api, editionId))
  const statusKey = verificationLinkOptions(api, editionId).queryKey
  const refresh = () => queryClient.invalidateQueries({ queryKey: statusKey })
  const reads = () => queryClient.getQueryState(statusKey)?.dataUpdateCount ?? 0
  const issue = useMutation({
    ...issueVerificationLinkOptions(api),
    meta: { success: msg`The verification link is issued.` },
    onSuccess: async (made) => {
      setCopied(false)
      setIssued({ ...made, reads: null })
      // The refresh drops a read under way and reads again: what it brings is after the issue.
      await refresh()
      const after = reads()
      setIssued((held) => held && { ...held, reads: after })
    },
    // A refusal names what is missing, that the shop opened, or the link another member issued
    // since: all are read again as they stand.
    onError: () =>
      Promise.all([queryClient.invalidateQueries({ queryKey: shopKey(api) }), refresh()]),
  })
  const end = useMutation({
    ...endVerificationLinkOptions(api),
    meta: { success: msg`The verification link is ended.` },
    onSuccess: async () => {
      setIssued(null)
      await refresh()
    },
  })

  const copy = async (address: string) => {
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
    } catch (error) {
      notifyFailure(error)
    }
  }

  if (link.isPending) {
    return (
      <Loading>
        <Section title={<Trans>Verification link</Trans>}>
          <FormSkeleton fields={2} />
        </Section>
      </Loading>
    )
  }
  // A status read past the one that followed the issue says whether the address still opens: one
  // that no link opens, or one that opens until another moment, retires it. What was read before,
  // and a read that failed, say nothing of it; reads are counted, not timed, so one in the same
  // millisecond as the issue is no proof either. A retired address is forgotten, so that a
  // refresh failing later does not bring it back.
  const retired =
    issued !== null &&
    issued.reads !== null &&
    link.isSuccess &&
    reads() > issued.reads &&
    (!link.data.opens || link.data.expiresAt !== issued.expiresAt)
  if (retired) setIssued(null)
  const shown = retired ? null : issued
  const address = shown && (
    <div className="flex max-w-2xl flex-col gap-2">
      <p className="text-sm font-medium">
        <Trans>The verification link, until {time.format(shown.expiresAt)}:</Trans>
      </p>
      <div className="flex items-center gap-2">
        <Input
          readOnly
          aria-label={i18n._(msg`Verification link`)}
          value={shown.link}
          onFocus={(event) => event.currentTarget.select()}
        />
        <Button variant="outline" onClick={() => void copy(shown.link)}>
          {copied ? <Trans>Copied</Trans> : <Trans>Copy the link</Trans>}
        </Button>
      </div>
      <p className="text-muted-foreground text-sm">
        <Trans>
          This link will not be shown again: copy it now. Whoever holds it sees the shop and its
          seller’s details. A lost link is replaced by issuing a new one.
        </Trans>
      </p>
    </div>
  )
  // The address is shown once: a status that could not be read keeps it beside the error.
  if (link.isError) {
    if (!address) return <ErrorMessage error={link.error} />
    return (
      <Section title={<Trans>Verification link</Trans>}>
        <ErrorMessage error={link.error} />
        {address}
      </Section>
    )
  }

  const { opens, expiresAt, conditions } = link.data
  const lacking = VERIFICATION_CONDITIONS.filter((condition) => !conditions[condition])
  // A first issue says it replaces nothing, and the API refuses it while a link opens; only the
  // modal of N3 says it replaces.
  const mutate = (replace: boolean) =>
    issue.mutateAsync({ params: { editionId }, body: { replace } })

  return (
    <Section title={<Trans>Verification link</Trans>}>
      <p className="max-w-2xl text-sm">
        <Trans>
          Whoever holds the verification link sees the edition’s page and walks the shop to its
          Summary with no sign-in, though the shop is not open. Hand it to whoever verifies the
          shop, such as the payment provider. It orders nothing.
        </Trans>
      </p>
      <p className="text-sm">
        {opens && expiresAt ? (
          <Trans>The shop has a verification link. It opens until {time.format(expiresAt)}.</Trans>
        ) : (
          <Trans>The shop has no verification link.</Trans>
        )}
      </p>
      {opens && lacking.length > 0 && (
        <Alert role="status">
          <AlertTitle>
            <Trans>The shop under the link lacks what it needs:</Trans>
          </AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-5">
              {lacking.map((condition) => (
                <li key={condition}>{i18n._(CONDITION_LABELS[condition])}</li>
              ))}
            </ul>
            <Trans>
              The link keeps opening, and its holder sees the shop without them. Make them whole
              again before the shop is verified.
            </Trans>
          </AlertDescription>
        </Alert>
      )}
      <h3 id={listId} className="text-sm font-medium">
        <Trans>What a verification link needs</Trans>
      </h3>
      <ul aria-labelledby={listId} className="flex max-w-2xl flex-col gap-2 text-sm">
        {VERIFICATION_CONDITIONS.map((condition) => (
          <li key={condition} className="flex items-center justify-between gap-4">
            <span>{i18n._(CONDITION_LABELS[condition])}</span>
            {conditions[condition] ? (
              <Badge variant="secondary">
                <Trans>Met</Trans>
              </Badge>
            ) : (
              <Badge variant="destructive">
                <Trans>Missing</Trans>
              </Badge>
            )}
          </li>
        ))}
      </ul>
      {address}
      {canWrite && (
        <div className="flex flex-wrap gap-2">
          {opens ? (
            <>
              <IrreversibleAction
                label={<Trans>Issue a new link</Trans>}
                title={<Trans>Issue a new verification link?</Trans>}
                action={<Trans>Issue a new link</Trans>}
                onConfirm={() => mutate(true)}
              >
                <Trans>
                  The link now in use stops working, and whoever was handed it loses it. The new
                  link is shown once, and no screen brings the old one back.
                </Trans>
              </IrreversibleAction>
              <IrreversibleAction
                label={<Trans>End the link</Trans>}
                title={<Trans>End the verification link?</Trans>}
                action={<Trans>End the link</Trans>}
                onConfirm={() => end.mutateAsync({ params: { editionId } })}
              >
                <Trans>Whoever was handed the link loses it, and no screen brings it back.</Trans>
              </IrreversibleAction>
            </>
          ) : (
            <Button
              disabled={issue.isPending}
              onClick={() => void mutate(false).catch(() => undefined)}
            >
              <Trans>Issue a verification link</Trans>
            </Button>
          )}
        </div>
      )}
    </Section>
  )
}
