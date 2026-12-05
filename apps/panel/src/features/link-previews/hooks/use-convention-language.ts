import { type I18n, setupI18n } from '@lingui/core'
import { activateLocale, DEFAULT_LOCALE, isLocale } from '@opos/i18n'
import { useQuery } from '@tanstack/react-query'

/**
 * The shared messages in the convention's language, which the head of its pages is written in
 * whatever the panel's own language (docs/specs/0024-link-previews.md, L1), in an instance of
 * their own; undefined while they load.
 */
export function useConventionLanguage(locale: string): I18n | undefined {
  const language = isLocale(locale) ? locale : DEFAULT_LOCALE
  return useQuery({
    queryKey: ['convention-language', language],
    queryFn: async () => {
      const i18n = setupI18n()
      await activateLocale(i18n, language)
      return i18n
    },
    staleTime: Infinity,
    gcTime: Infinity,
    // An instance of messages, kept as it is: it is no answer to compare with the last one.
    structuralSharing: false,
  }).data
}
