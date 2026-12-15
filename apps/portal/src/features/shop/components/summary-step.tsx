import { cn } from 'cn'
import { Trans, useLingui } from '@lingui/react/macro'
import { type Offer, type PricedLine } from '@opos/contract'
import { useState } from 'react'
import { env } from '../../../shared/config/env'
import {
  Button,
  CheckboxField,
  ErrorMessage,
  FormField,
  Input,
  linkClass,
  Section,
  Separator,
  tapTargetClass,
} from '../../../shared/ui'
import { useMoney, useSentence } from '../hooks/use-money'
import { type Draft, isAccepted, summaryIssues, withConsent } from '../model/checkout'
import { documentVersionUrl } from '../model/files'

/** The name of a line as the summary and the emails write it. */
export const lineName = (line: Pick<PricedLine, 'name' | 'variant' | 'quantity'>) => {
  const name = line.variant.length > 0 ? `${line.name} (${line.variant.join(', ')})` : line.name
  return line.quantity > 1 ? `${line.quantity} × ${name}` : name
}

/** What the shop made of the discount code a buyer entered at the Summary. */
export interface DiscountState {
  /** The shop took the code: its line is among the lines, and the total is lowered. */
  applied: boolean
  /** The shop refused it: the one thing a buyer is told of a code that cannot be used. */
  refused: boolean
  pending: boolean
  /** Anything else that went wrong asking, such as too many tries. */
  failure: unknown
}

/**
 * The summary (docs/specs/0004-checkout-and-orders.md, C14, C15, O4): the email the QR code goes
 * to, the lines with their prices and the total due, the seller the buyer's contract is with
 * (docs/specs/0029-seller-details-on-the-shops-pages.md, R2 and R3), then the edition's consents
 * with the required ones marked, the provider's own consent as its module words it, and a teen's
 * acknowledgement. What is still missing is marked once the buyer tried to place the order.
 */
export function SummaryStep({
  offer,
  draft,
  tenantSlug,
  lines,
  totalMinor,
  email,
  marked,
  changedConsents,
  discount,
  joins,
  change,
}: {
  offer: Offer
  draft: Draft
  tenantSlug: string
  lines: readonly PricedLine[]
  totalMinor: number
  /** The address the QR code goes to: the account's, or the one typed. */
  email: string
  /** Whether the buyer tried to place the order: what is missing shows from then on. */
  marked: boolean
  /**
   * The consents whose document changed since the buyer accepted them: each says so until it
   * is accepted again.
   */
  changedConsents: readonly string[]
  /** What the shop made of the discount code the draft holds. */
  discount: DiscountState
  /** The number of the paid order "Buy more" adds to, whose QR code this order joins. */
  joins?: string
  change: (changes: Partial<Draft>) => void
}) {
  const { t } = useLingui()
  const money = useMoney(offer.currency)
  const sentence = useSentence()
  const missing = summaryIssues(offer, draft, totalMinor)
  const providerConsent = totalMinor > 0 ? (offer.provider?.consent ?? null) : null
  const required = offer.consents.filter((consent) => consent.isRequired)
  const mark = (
    <strong className="text-destructive">
      <Trans>Accept this to place the order.</Trans>
    </strong>
  )
  // The field keeps what is typed; the draft holds a code only once the buyer applies it.
  const [code, setCode] = useState(draft.discountCode)
  const appliedCode = draft.discountCode.trim().toUpperCase()
  // A consent is accepted as it stands here: with the version of the document linked beside it.
  const tick = (consent: Offer['consents'][number], ticked: boolean) =>
    change({ consents: withConsent(draft, consent, ticked) })

  const card = 'gap-4 p-4 text-body lg:p-5'
  const showsCode = discount.applied || offer.discountCodesUsable || draft.discountCode !== ''

  return (
    <div className="flex flex-col gap-7 lg:gap-8">
      <Section level={3} title={t`In your order`} className={card}>
        <p>
          {joins ? (
            <Trans>
              What you order now joins the QR code of the order {joins}: you show the same code. Its
              confirmation will be sent to <strong>{email}</strong>.
            </Trans>
          ) : (
            <Trans>
              The QR code of your order will be sent to <strong>{email}</strong>.
            </Trans>
          )}
        </p>
        <div className="flex flex-col gap-2">
          <div>
            <table className="w-full text-left">
              <caption className="sr-only">
                <Trans>Your order</Trans>
              </caption>
              <tbody>
                {lines.map((line) => (
                  <tr key={`${line.kind}:${line.variantId ?? line.addOnId ?? line.ticketTypeId}`}>
                    <th scope="row" className="py-1.5 pr-2 font-normal">
                      {line.kind === 'discount' ? (
                        <Trans>Discount code {appliedCode}</Trans>
                      ) : (
                        lineName(line)
                      )}
                    </th>
                    <td className="py-1.5 text-right whitespace-nowrap tabular-nums">
                      {money(line.amountMinor)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t">
                  <th scope="row" className="pt-2.5 pr-2 pb-2 font-bold">
                    <Trans>Total due</Trans>
                  </th>
                  <td className="text-heading pt-2.5 pb-2 text-right whitespace-nowrap tabular-nums">
                    {money(totalMinor)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          {lines.some((line) => line.kind === 'merchandise') && (
            <p className="text-muted-foreground text-body">
              <Trans>Merchandise is picked up at the convention. It is not shipped.</Trans>
            </p>
          )}
        </div>
      </Section>

      {showsCode && (
        <Section level={3} title={t`Discount`} className={card}>
          {discount.applied ? (
            <p className="flex flex-wrap items-center gap-2 text-body">
              <Trans>Code {appliedCode} is applied.</Trans>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setCode('')
                  change({ discountCode: '' })
                }}
              >
                <Trans>Remove the code</Trans>
              </Button>
            </p>
          ) : (
            // No field while no code of the edition could lower an order; one the buyer entered
            // before stays, so its refusal is read and it can be changed.
            (offer.discountCodesUsable || draft.discountCode !== '') && (
              <div className="flex flex-col gap-2">
                <div className="flex max-w-md items-end gap-2">
                  <div className="flex-1">
                    <FormField
                      label={<Trans>Discount code</Trans>}
                      error={
                        discount.refused && <Trans>This code cannot be used for this order.</Trans>
                      }
                    >
                      {(control) => (
                        <Input
                          {...control}
                          value={code}
                          maxLength={60}
                          autoComplete="off"
                          autoCapitalize="characters"
                          spellCheck={false}
                          onChange={(event) => setCode(event.target.value)}
                          onKeyDown={(event) => {
                            // Enter applies the code: it never places the order.
                            if (event.key !== 'Enter') return
                            event.preventDefault()
                            change({ discountCode: code.trim() })
                          }}
                        />
                      )}
                    </FormField>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={discount.pending || code.trim() === ''}
                    onClick={() => change({ discountCode: code.trim() })}
                  >
                    <Trans>Apply the code</Trans>
                  </Button>
                </div>
                <ErrorMessage error={discount.failure} />
              </div>
            )
          )}
        </Section>
      )}

      {offer.seller && (
        <Section level={3} title={t`Seller`} className={card}>
          <p className="text-heading">{offer.seller.name}</p>
          {/* Label over value on a phone, side by side on one baseline where there is room. */}
          <dl className="flex flex-col gap-3 sm:grid sm:grid-cols-[auto_1fr] sm:items-baseline sm:gap-x-6 sm:gap-y-2">
            <div className="flex flex-col gap-0.5 sm:contents">
              <dt className="text-muted-foreground">
                <Trans>Address</Trans>
              </dt>
              <dd className="whitespace-pre-line">{offer.seller.address}</dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:contents">
              <dt className="text-muted-foreground">
                <Trans>Register or tax number</Trans>
              </dt>
              <dd className="tabular-nums wrap-anywhere">{offer.seller.registrationNumber}</dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:contents">
              <dt className="text-muted-foreground">
                <Trans>Contact email</Trans>
              </dt>
              <dd>
                {/* Tall enough for a finger, as the seller band's link. */}
                <a
                  href={`mailto:${offer.seller.contactEmail}`}
                  className={cn(linkClass, tapTargetClass, 'wrap-anywhere')}
                >
                  {offer.seller.contactEmail}
                </a>
              </dd>
            </div>
          </dl>
          <Separator />
          <p className="text-muted-foreground text-caption">
            <Trans>Your contract is with the seller, who runs the convention, not with OPOS.</Trans>
          </p>
        </Section>
      )}

      <Section level={3} title={t`Consents`} className={card}>
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">
            <Trans>Consents</Trans>
          </legend>
          {required.length > 0 && (
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  change({
                    consents: required
                      .filter((consent) => !isAccepted(draft, consent.id))
                      .reduce(
                        (consents, consent) => withConsent({ consents }, consent, true),
                        draft.consents,
                      ),
                    // The provider's own consent only when its module allows it.
                    providerConsent:
                      draft.providerConsent || (providerConsent?.selectAllAllowed ?? false),
                  })
                }
              >
                <Trans>Select all required</Trans>
              </Button>
            </div>
          )}
          {offer.consents.map((consent) => (
            <CheckboxField
              key={consent.id}
              label={consent.isRequired ? t`${consent.text} (required)` : consent.text}
              hint={
                <>
                  {consent.documentVersionId && (
                    <a
                      href={documentVersionUrl(
                        env.VITE_API_URL,
                        tenantSlug,
                        consent.documentVersionId,
                      )}
                      className={linkClass}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Trans>Read the document</Trans>
                    </a>
                  )}{' '}
                  {changedConsents.includes(consent.id) && !isAccepted(draft, consent.id) ? (
                    <strong className="text-destructive">
                      <Trans>The document has changed. Read it and accept this again.</Trans>
                    </strong>
                  ) : (
                    marked && missing.consents.includes(consent.id) && mark
                  )}
                </>
              }
              checked={isAccepted(draft, consent.id)}
              onChange={(ticked) => tick(consent, ticked)}
            />
          ))}
          {providerConsent && (
            <CheckboxField
              label={t`${sentence(providerConsent.text)} (required)`}
              hint={
                <>
                  {providerConsent.links.map((link) => (
                    <a
                      key={link.url}
                      href={link.url}
                      className={cn(linkClass, 'mr-2')}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {sentence(link.label)}
                    </a>
                  ))}
                  {marked && missing.provider && mark}
                </>
              }
              checked={draft.providerConsent}
              onChange={(ticked) => change({ providerConsent: ticked })}
            />
          )}
          {draft.ageBand === 'teen' && (
            <CheckboxField
              label={t`I know that the ticket holder brings the guardian’s consent on paper to the convention. (required)`}
              hint={marked && missing.guardian ? mark : undefined}
              checked={draft.guardianAcknowledged}
              onChange={(ticked) => change({ guardianAcknowledged: ticked })}
            />
          )}
        </fieldset>
      </Section>
    </div>
  )
}
