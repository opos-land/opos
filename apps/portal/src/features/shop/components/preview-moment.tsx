import { useLingui } from '@lingui/react/macro'
import { formatDateTime, isLocale, type Locale } from '@opos/i18n'
import { activeLocale } from '../../../shared/lib/i18n'
import { FormField, NativeSelect, NativeSelectOption } from '../../../shared/ui'

/** A moment of the preview, as a date and an hour of the convention. */
export const formatMoment = (moment: string, locale: Locale, timeZone: string) =>
  formatDateTime(new Date(moment), locale, timeZone, { dateStyle: 'medium', timeStyle: 'short' })

/**
 * The moment the organizers' preview of a shop shows its offer at, chosen among the moments the
 * offer changes at: now first, then each coming one, as a date and an hour of the convention
 * (docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md).
 */
export function PreviewMoment({
  at,
  moments,
  timeZone,
  onChange,
}: {
  /** The moment the offer is shown at. */
  at: string
  /** The moments the offer changes at, now first. */
  moments: readonly string[]
  timeZone: string
  onChange: (moment: string) => void
}) {
  const { i18n, t } = useLingui()
  const locale = isLocale(i18n.locale) ? i18n.locale : activeLocale()
  const now = moments[0]
  // A moment the address named that is no longer among them still shows as the one chosen.
  const shown = moments.includes(at) ? moments : [...moments, at].sort()
  const label = (moment: string) =>
    moment === now ? t`Now` : formatMoment(moment, locale, timeZone)

  return (
    <FormField
      label={t`Show the offer as it stands on`}
      hint={t`What has been sold counts as it stands now.`}
    >
      {(control) => (
        <NativeSelect {...control} value={at} onChange={(event) => onChange(event.target.value)}>
          {shown.map((moment) => (
            <NativeSelectOption key={moment} value={moment}>
              {label(moment)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
    </FormField>
  )
}
