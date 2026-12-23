import { Trans, useLingui } from '@lingui/react/macro'
import { CONTACT_EMAIL } from '@opos/contract'
import { isLocale } from '@opos/i18n'
import { activeLocale } from '../../../shared/lib/i18n'
import { usePageTitle } from '../../../shared/lib/page-title'
import { Page } from '../../../shared/ui'
import { LegalDocument } from '../components/legal-document'
import { LegalSummary } from '../components/legal-summary'
import policy from '../documents/privacy-policy.pl.md?raw'
import { formatInForceFrom } from '../in-force'
import { OPERATOR, PRIVACY_POLICY_IN_FORCE_FROM } from '../operator'

/**
 * The privacy policy: a summary in plain language in the reader's language, then the policy itself
 * in Polish, which binds
 * (docs/adr/0201-bind-the-legal-documents-in-polish-under-a-summary-in-plain-language.md).
 */
export function PrivacyPage() {
  const { t, i18n } = useLingui()
  usePageTitle(t`Privacy policy`)
  const inForceFrom = formatInForceFrom(
    isLocale(i18n.locale) ? i18n.locale : activeLocale(),
    PRIVACY_POLICY_IN_FORCE_FROM,
  )
  return (
    <Page
      title={<Trans>Privacy policy</Trans>}
      lead={<Trans>How OPOS handles your personal data.</Trans>}
    >
      <LegalSummary
        binding={
          <Trans>
            This summary is not part of the privacy policy. The privacy policy in force from{' '}
            {inForceFrom} is the Polish text below.
          </Trans>
        }
      >
        <li>
          <Trans>
            We keep what your account needs: your name, your public name, your email address and
            what you do on OPOS. We sell no data and show no advertising.
          </Trans>
        </li>
        <li>
          <Trans>
            When you buy a ticket, the convention controls the data of your order, and OPOS keeps it
            on the convention’s behalf.
          </Trans>
        </li>
        <li>
          <Trans>
            Your data stays in the European Economic Area, but for the few cases the policy names,
            such as signing in with Google.
          </Trans>
        </li>
        <li>
          <Trans>No tracking or advertising cookies.</Trans>
        </li>
        <li>
          <Trans>
            You may see, correct, take and erase your data, and delete your account yourself in its
            settings.
          </Trans>
        </li>
        <li>
          <Trans>
            Write to {CONTACT_EMAIL} about your data. You may also complain to the Polish data
            protection authority.
          </Trans>
        </li>
      </LegalSummary>
      <LegalDocument
        text={policy}
        values={{
          ...OPERATOR,
          contactEmail: CONTACT_EMAIL,
          inForceFrom: formatInForceFrom('pl', PRIVACY_POLICY_IN_FORCE_FROM),
        }}
      />
    </Page>
  )
}
