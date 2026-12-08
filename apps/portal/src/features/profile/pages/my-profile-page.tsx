import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  ErrorMessage,
  linkClass,
  FormSkeleton,
  PageSkeleton,
  Page,
  Section,
} from '../../../shared/ui'
import { accountOptions, myProfileOptions } from '../api/profile'
import { AvatarForm } from '../components/avatar-form'
import { ProfileForm } from '../components/profile-form'
import { Publication } from '../components/publication'
import { TakedownNotice } from '../components/takedown-notice'

/**
 * `/account/profile`: where an account changes its profile, uploads its avatar and publishes or
 * withdraws the profile; while an admin holds it down, why, and the way to ask for a review
 * (docs/specs/0016-public-profile.md). The name the profile shows is the account's, changed on
 * the account's page.
 */
export function MyProfilePage() {
  const { t } = useLingui()
  usePageTitle(t`Your profile`)
  // The name the initials come from, as the account's page last saved it.
  const account = useQuery(accountOptions())
  const profile = useQuery(myProfileOptions())

  // The way to the account needs no data: the wait draws it as the page does.
  const toAccount = (
    <p>
      <Link to="/account" className={linkClass}>
        <Trans>Your account</Trans>
      </Link>
    </p>
  )

  if (profile.isError) return <ErrorMessage error={profile.error} />
  if (account.isError) return <ErrorMessage error={account.error} />
  if (profile.isPending || account.isPending) {
    return (
      <PageSkeleton
        title={<Trans>Your profile</Trans>}
        lead={<Trans>What you show of yourself to everyone, once you publish it.</Trans>}
        back={false}
      >
        {toAccount}
        <Section title={<Trans>Avatar</Trans>}>
          <FormSkeleton fields={3} />
        </Section>
      </PageSkeleton>
    )
  }

  return (
    <Page
      title={<Trans>Your profile</Trans>}
      lead={<Trans>What you show of yourself to everyone, once you publish it.</Trans>}
    >
      {toAccount}
      {profile.data.takedown && <TakedownNotice takedown={profile.data.takedown} />}
      <Section title={<Trans>Avatar</Trans>}>
        <AvatarForm profile={profile.data} name={account.data} />
      </Section>
      <Section title={<Trans>What your profile holds</Trans>}>
        <ProfileForm profile={profile.data} />
      </Section>
      <Section title={<Trans>Who sees your profile</Trans>}>
        <Publication profile={profile.data} />
      </Section>
    </Page>
  )
}
