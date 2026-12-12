import { plural } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { type Offer } from '@opos/contract'
import { useState } from 'react'
import {
  Alert,
  AlertTitle,
  Button,
  ChoiceGroup,
  FormField,
  Input,
  linkClass,
  Notice,
  Section,
} from '../../../shared/ui'
import { useMoney } from '../hooks/use-money'
import {
  AGE_BAND_NAMES,
  bandMessage,
  bandYears,
  choosableBands,
  freeTicketTypes,
  isBlocked,
} from '../model/age-bands'
import { answerField, type Draft, type FieldIssue, ticketTypeOf } from '../model/checkout'

/** What is wrong with a field, as its own message. */
function useIssueText() {
  const { t } = useLingui()
  return (issue: FieldIssue | undefined, field: 'email' | 'confirmation' | 'ageBand' | 'other') => {
    if (!issue) return undefined
    if (issue === 'required') return t`Fill in this field.`
    if (issue === 'mismatch') return t`Emails do not match.`
    if (issue === 'too-long') {
      return t`The payment provider cannot take an email address this long. Use a shorter one.`
    }
    // The blocked band's message stands in the step, which says it better than a field's error.
    if (issue === 'blocked') return undefined
    if (issue === 'not-allowed') return t`This ticket type is not sold for this age band.`
    return field === 'email' ? t`Enter a valid email address.` : t`This value is not valid.`
  }
}

/**
 * The first step (docs/specs/0004-checkout-and-orders.md, C4-C9, C18): what the ticket type
 * gives, then the ticket holder's name and age band, a visitor's email typed twice, and the
 * edition's custom fields. An order of merchandise alone asks for the buyer's name and email
 * only. The name may stay empty, and says so. No field shows an error before the buyer tried to
 * go on.
 */
export function HolderStep({
  offer,
  draft,
  issues,
  accountEmail,
  change,
  switchTicketType,
}: {
  offer: Offer
  draft: Draft
  /** The fields that do not hold, shown once the buyer tried to go on. */
  issues: Record<string, FieldIssue>
  /** The signed-in buyer's email, which is the account's and cannot be changed. */
  accountEmail: string | null
  change: (changes: Partial<Draft>) => void
  /** Takes another ticket type, keeping what was entered, as the shop's listing does. */
  switchTicketType: (ticketTypeId: string) => void
}) {
  const { t, i18n } = useLingui()
  const money = useMoney(offer.currency)
  const issueText = useIssueText()
  const type = ticketTypeOf(offer, draft)
  const merchOnly = draft.ticketTypeId === null
  const blocked = !merchOnly && isBlocked(offer, draft.ageBand)
  const message = merchOnly ? null : bandMessage(offer, draft.ageBand)
  // The buyer who keeps the paid ticket type is not asked again for the same band.
  const [kept, setKept] = useState<string | null>(null)
  const free = merchOnly || blocked ? [] : freeTicketTypes(offer, draft)
  const freeNames = free.map((other) => other.name).join(', ')
  const paidName = type?.name
  const offered = free.length > 0 && kept !== `${draft.ticketTypeId}:${draft.ageBand}`
  // The ticket types that sell for the age band chosen, when this one does not.
  const allowing =
    issues.ageBand === 'not-allowed' && draft.ageBand
      ? offer.ticketTypes
          .filter((other) => other.state === 'on-sale' && other.ageBands.includes(draft.ageBand!))
          .map((other) => other.name)
          .join(', ')
      : ''

  const card = 'gap-5 p-4 text-[0.9375rem] lg:gap-6 lg:p-5'
  const aboutType =
    type &&
    (type.longDescription !== '' ||
      type.perks.length > 0 ||
      type.discountsExcluded ||
      (type.priceMinor !== null && type.supporterPrices.length > 0))

  return (
    <div className="flex flex-col gap-7 lg:gap-8">
      {type && aboutType && (
        <Section level={3} title={type.name} className={card}>
          {type.longDescription && <p>{type.longDescription}</p>}
          {type.perks.length > 0 && (
            <ul className="list-disc pl-5">
              {type.perks.map((perk) => (
                <li key={perk}>{perk}</li>
              ))}
            </ul>
          )}
          {type.discountsExcluded && (
            <p className="text-muted-foreground text-sm">
              <Trans>No discount code applies to this ticket type.</Trans>
            </p>
          )}
          {type.priceMinor !== null && type.supporterPrices.length > 0 && (
            // The regular price as the empty choice, which the draft keeps as no supporter price.
            <ChoiceGroup
              legend={<Trans>Price</Trans>}
              hint={
                <Trans>
                  A supporter price is a higher price you choose to support the convention.
                </Trans>
              }
              name="supporterPriceMinor"
              value={String(draft.supporterPriceMinor ?? '')}
              onChange={(next) =>
                change({ supporterPriceMinor: next === '' ? null : Number(next) })
              }
              choices={[
                { value: '', title: money(type.priceMinor), description: t`Regular price` },
                ...type.supporterPrices.map((price) => ({
                  value: String(price),
                  title: money(price),
                  description: t`Supporter price`,
                })),
              ]}
            />
          )}
        </Section>
      )}

      <Section
        level={3}
        title={merchOnly ? t`Your details` : t`Ticket holder’s details`}
        className={card}
      >
        <FormField
          label={
            merchOnly ? (
              <Trans>Your name or nickname (optional)</Trans>
            ) : (
              <Trans>Ticket holder’s name or nickname (optional)</Trans>
            )
          }
        >
          {(control) => (
            <Input
              {...control}
              name="holderName"
              autoComplete="name"
              maxLength={200}
              value={draft.holderName}
              onChange={(event) => change({ holderName: event.target.value })}
            />
          )}
        </FormField>

        {!merchOnly && type && (
          <ChoiceGroup
            legend={<Trans>Age band</Trans>}
            hint={<Trans>By the ticket holder’s age on the first day of the edition.</Trans>}
            error={
              issues.ageBand === 'not-allowed' && allowing !== ''
                ? t`This ticket type is not sold for this age band. Ticket types sold for it: ${allowing}.`
                : issueText(issues.ageBand, 'ageBand')
            }
            name="ageBand"
            value={draft.ageBand}
            onChange={(band) => change({ ageBand: band, guardianAcknowledged: false })}
            choices={choosableBands(offer).map((band) => {
              const years = bandYears(band, offer.ageBands)
              return {
                value: band,
                title: i18n._(AGE_BAND_NAMES[band]),
                description: years && i18n._(years),
              }
            })}
          />
        )}
        {blocked && message && (
          <Alert variant="destructive">
            <AlertTitle className="whitespace-pre-line">{message}</AlertTitle>
          </Alert>
        )}
        {!blocked && !merchOnly && draft.ageBand === 'child' && (
          <Notice>
            <Trans>A child enters only with a guardian present.</Trans>
          </Notice>
        )}
        {!blocked && !merchOnly && draft.ageBand === 'teen' && (
          <Notice>
            <Trans>A teen brings the guardian’s consent on paper to the convention.</Trans>{' '}
            {offer.guardianConsentFormUrl && (
              <a
                href={offer.guardianConsentFormUrl}
                className={linkClass}
                target="_blank"
                rel="noreferrer"
              >
                <Trans>Download the guardian consent form</Trans>
              </a>
            )}
          </Notice>
        )}
        {!blocked && message && (
          <Notice>
            <span className="whitespace-pre-line">{message}</span>
          </Notice>
        )}
        {offered && type && (
          // A8: the ticket type on sale at no price for the band chosen, which the buyer takes
          // with what was entered or leaves.
          <Notice>
            <div className="flex flex-col gap-3">
              <p>
                {plural(free.length, {
                  one: `A free ticket type is sold for this age band: ${freeNames}.`,
                  other: `Free ticket types are sold for this age band: ${freeNames}.`,
                })}
              </p>
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                {free.map((other) => {
                  const freeName = other.name
                  return (
                    <Button key={other.id} type="button" onClick={() => switchTicketType(other.id)}>
                      <Trans>Switch to {freeName}</Trans>
                    </Button>
                  )
                })}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setKept(`${draft.ticketTypeId}:${draft.ageBand}`)}
                >
                  <Trans>Keep {paidName}</Trans>
                </Button>
              </div>
            </div>
          </Notice>
        )}
      </Section>

      {!blocked && (
        <Section level={3} title={t`Contact`} className={card}>
          {accountEmail !== null ? (
            <>
              <p>
                <Trans>
                  The QR code will be sent to your account’s email address:{' '}
                  <strong>{accountEmail}</strong>
                </Trans>
              </p>
              {offer.provider && accountEmail.length > offer.provider.maxEmailLength && (
                <p className="text-destructive" role="alert">
                  <Trans>
                    The payment provider cannot take an email address as long as your account’s, so
                    this account cannot pay here. Sign out and order with a shorter email address.
                  </Trans>
                </p>
              )}
            </>
          ) : (
            <>
              <FormField
                label={<Trans>Email address</Trans>}
                hint={<Trans>The QR code of your order will be sent to this email address.</Trans>}
                error={issueText(issues.email, 'email')}
              >
                {(control) => (
                  <Input
                    {...control}
                    type="email"
                    name="email"
                    autoComplete="email"
                    value={draft.email}
                    onChange={(event) => change({ email: event.target.value })}
                  />
                )}
              </FormField>
              <FormField
                label={<Trans>Repeat the email address</Trans>}
                error={issueText(issues.emailConfirmation, 'confirmation')}
              >
                {(control) => (
                  <Input
                    {...control}
                    type="email"
                    name="emailConfirmation"
                    autoComplete="email"
                    value={draft.emailConfirmation}
                    onChange={(event) => change({ emailConfirmation: event.target.value })}
                  />
                )}
              </FormField>
            </>
          )}
        </Section>
      )}

      {!blocked && !merchOnly && offer.customFields.length > 0 && (
        <Section level={3} title={t`Questions from the convention`} className={card}>
          {offer.customFields.map((field) => (
            <FormField
              key={field.id}
              label={field.isRequired ? field.label : t`${field.label} (optional)`}
              error={issueText(issues[answerField(field.id)], 'other')}
            >
              {(control) => (
                <Input
                  {...control}
                  name={answerField(field.id)}
                  maxLength={200}
                  value={draft.answers[field.id] ?? ''}
                  onChange={(event) =>
                    change({ answers: { ...draft.answers, [field.id]: event.target.value } })
                  }
                />
              )}
            </FormField>
          ))}
        </Section>
      )}
    </div>
  )
}
