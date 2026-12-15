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

/** A link just issued: the one time the panel holds its address. */
interface Issued {
  link: string
  expiresAt: string
}

/**
 * The verification link of the edition's shop (docs/specs/0031-shop-verification-link.md, N1-N3):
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
  return <LinkSection editionId={editionId} canWrite={canWrite} />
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
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: verificationLinkOptions(api, editionId).queryKey })
  const issue = useMutation({
    ...issueVerificationLinkOptions(api),
    meta: { success: msg`The verification link is issued.` },
    onSuccess: async (made) => {
      setCopied(false)
      setIssued(made)
      await refresh()
    },
    // A refusal names what is missing, or that the shop opened: both are read again as they stand.
    onError: () => queryClient.invalidateQueries({ queryKey: shopKey(api) }),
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
  if (link.isError) return <ErrorMessage error={link.error} />

  const { opens, expiresAt, conditions } = link.data
  const lacking = VERIFICATION_CONDITIONS.filter((condition) => !conditions[condition])
  const mutate = () => issue.mutateAsync({ params: { editionId } })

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
      {issued && (
        <div className="flex max-w-2xl flex-col gap-2">
          <p className="text-sm font-medium">
            <Trans>The verification link, until {time.format(issued.expiresAt)}:</Trans>
          </p>
          <div className="flex items-center gap-2">
            <Input
              readOnly
              aria-label={i18n._(msg`Verification link`)}
              value={issued.link}
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button variant="outline" onClick={() => void copy(issued.link)}>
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
      )}
      {canWrite && (
        <div className="flex flex-wrap gap-2">
          {opens ? (
            <>
              <IrreversibleAction
                label={<Trans>Issue a new link</Trans>}
                title={<Trans>Issue a new verification link?</Trans>}
                action={<Trans>Issue a new link</Trans>}
                onConfirm={mutate}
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
            <Button disabled={issue.isPending} onClick={() => void mutate().catch(() => undefined)}>
              <Trans>Issue a verification link</Trans>
            </Button>
          )}
        </div>
      )}
    </Section>
  )
}
