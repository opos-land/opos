import { useLingui } from '@lingui/react/macro'
import { isLocale, SUPPORTED_LOCALES } from '@opos/i18n'
import { Globe } from 'lucide-react'
import { chooseSignedOutLocale, languageName } from '../../../shared/lib/i18n'
import { NativeSelect, NativeSelectOption } from '../../../shared/ui'

/**
 * A visitor's choice of the interface language, kept in this browser: the language on screen and
 * each language named in itself, behind a globe a visitor who reads none of the page still finds.
 * With no choice, the interface is in Polish. A signed-in account chooses on its account page.
 */
export function LanguageSwitcher() {
  const { t, i18n } = useLingui()
  const label = t`Language`

  return (
    <div className="flex items-center gap-1.5">
      <Globe aria-hidden className="size-4 shrink-0" />
      <NativeSelect
        size="sm"
        aria-label={label}
        title={label}
        value={i18n.locale}
        onChange={(event) => {
          if (isLocale(event.target.value)) void chooseSignedOutLocale(event.target.value)
        }}
      >
        {SUPPORTED_LOCALES.map((locale) => (
          <NativeSelectOption key={locale} value={locale} lang={locale}>
            {languageName(locale)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  )
}
