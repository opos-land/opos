import { Trans, useLingui } from '@lingui/react/macro'
import { CONTACT_EMAIL } from '@opos/contract'
import { type ReactNode } from 'react'
import { usePageTitle } from '../../../shared/lib/page-title'
import { linkClass, Page, plateButtonClass, Section } from '../../../shared/ui'

const mailto = `mailto:${CONTACT_EMAIL}`

function Points({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-2 pl-5 text-[0.9375rem]">{children}</ul>
}

/**
 * What OPOS gives a convention, for whoever runs one, linked from the footer of every screen: what
 * the organizer panel holds, where the money of the tickets goes, what the attendees get and how
 * a convention joins. It says only what the platform does today (docs/PRODUCT.md).
 */
export function OrganizersPage() {
  const { t } = useLingui()
  usePageTitle(t`Running a convention?`)
  return (
    <Page
      width="wide"
      title={<Trans>Running a convention?</Trans>}
      lead={
        <Trans>
          OPOS is free for conventions: your team runs its editions, programme and ticket sales in
          one panel, and your attendees find them in the portal, on a phone too.
        </Trans>
      }
      actions={
        <a href={mailto} className={plateButtonClass}>
          <Trans>Write to us</Trans>
        </a>
      }
    >
      <div className="grid items-start gap-6 lg:grid-cols-2 lg:gap-x-8">
        <Section title={<Trans>In the organizer panel</Trans>}>
          <Points>
            <li>
              <Trans>
                A team in which each organizer gets only the access they need: the whole convention,
                or one edition’s programme or ticket sales, for as long as you set.
              </Trans>
            </li>
            <li>
              <Trans>
                Editions with their venue on the map, listed in the portal once you publish them.
              </Trans>
            </li>
            <li>
              <Trans>The programme, with its speakers named by their accounts.</Trans>
            </li>
            <li>
              <Trans>
                Ticket sales: ticket types with price tiers, add-ons, merchandise, discount codes,
                and manual orders for a sale at a desk or by invoice.
              </Trans>
            </li>
            <li>
              <Trans>
                Checking tickets at the gate with a phone, which needs no account signed in.
              </Trans>
            </li>
            <li>
              <Trans>The sales report of each edition.</Trans>
            </li>
          </Points>
        </Section>
        <div className="flex flex-col gap-6">
          <Section title={<Trans>Payments</Trans>}>
            <p className="text-[0.9375rem]">
              <Trans>
                Ticket payments go straight to your convention’s own Przelewy24 account. OPOS never
                holds the money and charges no fees.
              </Trans>
            </p>
          </Section>
          <Section title={<Trans>For your attendees</Trans>}>
            <Points>
              <li>
                <Trans>
                  A page for the convention and for each edition: when and where it takes place, its
                  programme and its shop.
                </Trans>
              </li>
              <li>
                <Trans>A personal schedule, built by liking programme items.</Trans>
              </li>
              <li>
                <Trans>A shop that works on a phone, with the order’s QR code sent by email.</Trans>
              </li>
              <li>
                <Trans>One account for every convention on OPOS.</Trans>
              </li>
            </Points>
          </Section>
          <Section title={<Trans>How to join OPOS</Trans>}>
            <p className="text-[0.9375rem]">
              <Trans>
                The people who run OPOS add your convention and its head organizer, who then invites
                the rest of the team. Write to{' '}
                <a href={mailto} className={linkClass}>
                  {CONTACT_EMAIL}
                </a>{' '}
                to have yours added.
              </Trans>
            </p>
          </Section>
        </div>
      </div>
    </Page>
  )
}
