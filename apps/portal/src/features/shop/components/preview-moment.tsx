import { useLingui } from '@lingui/react/macro'
import { formatDateTime, isLocale, type Locale } from '@opos/i18n'
import { activeLocale } from '../../../shared/lib/i18n'
import { FormField, NativeSelect, NativeSelectOption } from '../../../shared/ui'

/** A moment of the preview, as a date and an hour of the convention. */
export const formatMoment = (moment: string, locale: Locale, timeZone: string) =>
  formatDateTime(new Date(moment), locale, timeZone, { dateStyle: 'medium', timeStyle: 'short' })

/**
 * Whether a preview's offer has a moment to choose: one to come, or now to go back to from the
 * moment to come it is shown at. A shop in test mode, ordered from now, names none.
 */
export const hasMomentToChoose = ({ at, moments }: { at: string; moments: readonly string[] }) =>
  moments.length > 1 || (moments.length === 1 && at !== moments[0])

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
  const now = moments[0] ?? at
  // A moment past, as the now an address kept from a while ago names, is now, as the API shows it.
  const chosen = Date.parse(at) > Date.parse(now) ? at : now
  // A moment to come the address named that is not among them still shows as the one chosen.
  const shown = moments.includes(chosen) ? moments : [...moments, chosen].sort()
  const label = (moment: string) =>
    moment === now ? t`Now` : formatMoment(moment, locale, timeZone)

  return (
    <FormField
      label={t`Show the offer as it stands on`}
      hint={t`What has been sold counts as it stands now.`}
    >
      {(control) => (
        <NativeSelect
          {...control}
          value={chosen}
          onChange={(event) => onChange(event.target.value)}
        >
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
