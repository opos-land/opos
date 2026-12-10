import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { SUPPORTED_LOCALES, isLocale } from '@opos/i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { accountLocale, languageName, loadLocale } from '../../../shared/lib/i18n'
import { usePageTitle } from '../../../shared/lib/page-title'
import { isTheme } from '../../../shared/lib/theme'
import {
  DescriptionSkeleton,
  ErrorMessage,
  FormField,
  FormSkeleton,
  Loading,
  NativeSelect,
  NativeSelectOption,
  PageHeader,
  Section,
} from '../../../shared/ui'
import { accountOptions, mergeSavedAccount, updateAccountOptions } from '../api/account'
import { TwoFactorCard } from '../components/two-factor-card'
import { signInMethods } from '../model/sign-in-methods'

const SYSTEM = 'system'

/**
 * The signed-in account, above any convention: its interface language and theme, and two-factor
 * authentication.
 */
export function AccountPage() {
  const { t } = useLingui()
  usePageTitle(t`Account`)
  const queryClient = useQueryClient()
  const account = useQuery(accountOptions())
  const update = useMutation({
    ...updateAccountOptions(),
    meta: { success: msg`The interface language is saved.` },
    onSuccess: async (saved) => {
      mergeSavedAccount(queryClient, saved)
      await loadLocale(accountLocale(saved.locale))
    },
  })

  // AccountTheme shows the saved theme once it is in the cached account.
  const saveTheme = useMutation({
    ...updateAccountOptions(),
    meta: { success: msg`The interface theme is saved.` },
    onSuccess: (saved) => mergeSavedAccount(queryClient, saved),
  })

  const changeLanguage = (value: string) => {
    if (isLocale(value)) update.mutate({ body: { locale: value } })
  }

  const changeTheme = (value: string) =>
    saveTheme.mutate({ body: { theme: isTheme(value) ? value : null } })

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* One wait for the email under the heading and the preferences. */}
      <Loading active={account.isPending}>
        <PageHeader title={<Trans>Account</Trans>} description={account.data?.email} />
        {account.isPending && <DescriptionSkeleton />}
        <ErrorMessage error={account.error} />
        <Section title={<Trans>Preferences</Trans>}>
          {account.isPending ? (
            <FormSkeleton fields={2} action={false} />
          ) : (
            <>
              <FormField label={t`Interface language`} hint={t`Saved on your account.`}>
                {(control) => (
                  <NativeSelect
                    {...control}
                    value={accountLocale(account.data?.locale)}
                    disabled={!account.data || update.isPending}
                    onChange={(event) => changeLanguage(event.target.value)}
                  >
                    {SUPPORTED_LOCALES.map((locale) => (
                      <NativeSelectOption key={locale} value={locale} lang={locale}>
                        {languageName(locale)}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                )}
              </FormField>
              <FormField label={t`Interface theme`} hint={t`Saved on your account.`}>
                {(control) => (
                  <NativeSelect
                    {...control}
                    value={account.data?.theme ?? SYSTEM}
                    disabled={!account.data || saveTheme.isPending}
                    onChange={(event) => changeTheme(event.target.value)}
                  >
                    <NativeSelectOption value={SYSTEM}>{t`The system's theme`}</NativeSelectOption>
                    <NativeSelectOption value="light">{t`Light`}</NativeSelectOption>
                    <NativeSelectOption value="dark">{t`Dark`}</NativeSelectOption>
                  </NativeSelect>
                )}
              </FormField>
            </>
          )}
        </Section>

        {account.data && (
          <Section title={<Trans>Two-factor authentication</Trans>}>
            <TwoFactorCard
              email={account.data.email}
              mfaEnabled={account.data.mfaEnabled}
              methods={signInMethods(account.data.signInMethods)}
            />
          </Section>
        )}
      </Loading>
    </div>
  )
}
