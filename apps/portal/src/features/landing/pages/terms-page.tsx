import { Trans, useLingui } from '@lingui/react/macro'
import { CONTACT_EMAIL } from '@opos/contract'
import { isLocale } from '@opos/i18n'
import { activeLocale } from '../../../shared/lib/i18n'
import { usePageTitle } from '../../../shared/lib/page-title'
import { Page } from '../../../shared/ui'
import { LegalDocument } from '../components/legal-document'
import { LegalSummary } from '../components/legal-summary'
import terms from '../documents/terms.pl.md?raw'
import { formatInForceFrom } from '../in-force'
import { OPERATOR, TERMS_IN_FORCE_FROM } from '../operator'

/**
 * The platform's terms (docs/specs/0016-public-profile.md, M1-M5), linked from the registration
 * form, from where a profile is published and from the footer: a summary in plain language in the
 * reader's language, then the terms themselves in Polish, which bind
 * (docs/adr/0201-bind-the-legal-documents-in-polish-under-a-summary-in-plain-language.md).
 */
export function TermsPage() {
  const { t, i18n } = useLingui()
  usePageTitle(t`Terms`)
  const inForceFrom = formatInForceFrom(
    isLocale(i18n.locale) ? i18n.locale : activeLocale(),
    TERMS_IN_FORCE_FROM,
  )
  return (
    <Page
      title={<Trans>Terms</Trans>}
      lead={<Trans>The rules of using OPOS. By creating an account you accept them.</Trans>}
    >
      <LegalSummary
        binding={
          <Trans>
            This summary is not part of the terms. The terms in force from {inForceFrom} are the
            Polish text below.
          </Trans>
        }
      >
        <li>
          <Trans>
            OPOS is free. You pay only for tickets, and you pay the convention that sells them.
          </Trans>
        </li>
        <li>
          <Trans>
            An account is for a person who is 16 or older. Creating one accepts these terms, and you
            may delete it at any time.
          </Trans>
        </li>
        <li>
          <Trans>
            When you buy a ticket, your contract is with the convention: it handles refunds and
            complaints about tickets.
          </Trans>
        </li>
        <li>
          <Trans>
            Your public name, avatar, profile and reviews are your own, with nothing offensive,
            hateful or unlawful, no spam and no advertising.
          </Trans>
        </li>
        <li>
          <Trans>
            Anyone may report content. A person decides what follows, tells you why by email, and
            you may contest it within 14 days.
          </Trans>
        </li>
        <li>
          <Trans>
            Questions and complaints go to {CONTACT_EMAIL}. We answer a complaint within 14 days.
          </Trans>
        </li>
      </LegalSummary>
      <LegalDocument
        text={terms}
        values={{
          ...OPERATOR,
          contactEmail: CONTACT_EMAIL,
          inForceFrom: formatInForceFrom('pl', TERMS_IN_FORCE_FROM),
        }}
      />
    </Page>
  )
}
