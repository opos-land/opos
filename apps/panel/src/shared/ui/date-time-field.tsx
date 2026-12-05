import {
  isToday,
  now,
  parseZonedDateTime,
  toCalendarDate,
  toCalendarDateTime,
  type ZonedDateTime,
} from '@internationalized/date'
import { useLingui } from '@lingui/react/macro'
import { isLocale } from '@opos/i18n'
import { cn } from 'cn'
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { type ClipboardEvent, type Ref, useContext, useLayoutEffect, useRef, useState } from 'react'
import {
  Button as AriaButton,
  Calendar,
  CalendarCell,
  CalendarGrid,
  DateInput,
  DatePicker,
  DatePickerStateContext,
  DateSegment,
  Dialog,
  Group,
  Heading,
  I18nProvider,
  Popover,
  TimeField,
} from 'react-aria-components'
import { readWallTime, type WallTimeKind } from '@/shared/lib/wall-time'
import { buttonVariants } from '@/shared/ui/button'

/** The locale each interface language writes a date in: day first, on a 24-hour clock. */
const ARIA_LOCALE = { en: 'en-GB', pl: 'pl-PL' } as const

const WALL_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

interface FieldProps {
  /** `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm`, the convention's wall time, or empty. */
  value: string
  /** The value once every segment holds one, `''` while any is empty. */
  onChange: (value: string) => void
  /** The convention's zone, whose wall time the value is: the calendar opens on its today. */
  timeZone: string
  onBlur?: () => void
  disabled?: boolean
  id?: string
  name?: string
  ref?: Ref<HTMLDivElement>
  'aria-labelledby'?: string
  'aria-describedby'?: string
  'aria-invalid'?: boolean
}

/**
 * A day and its time in segments, day, month, year, hour and minute, each typed or stepped on its
 * own, or a day picked from a calendar: React Aria's date picker, which holds the value the
 * browser's date and time field held. A date and time pasted whole fills every segment.
 */
export function DateTimeField(props: FieldProps) {
  return <WallTimeField kind="date-time" {...props} />
}

/** A day in segments, or picked from a calendar; the value the browser's date field held. */
export function DateField(props: FieldProps) {
  return <WallTimeField kind="date" {...props} />
}

function WallTimeField({
  kind,
  value,
  onChange,
  timeZone,
  onBlur,
  disabled,
  ref,
  'aria-invalid': invalid,
  ...field
}: FieldProps & { kind: WallTimeKind }) {
  const { t, i18n } = useLingui()
  const locale = ARIA_LOCALE[isLocale(i18n.locale) ? i18n.locale : 'en']

  // A disabled fieldset disables the browser's own fields alone, and the segments are none: the
  // field follows the fieldset it sits in, which a form disables for a member who only reads.
  const root = useRef<HTMLDivElement | null>(null)
  const [inDisabledFieldset, setInDisabledFieldset] = useState(false)
  useLayoutEffect(() => {
    const fieldset = root.current?.closest('fieldset')
    if (!fieldset) return
    const follow = () => setInDisabledFieldset(fieldset.matches(':disabled'))
    follow()
    const observer = new MutationObserver(follow)
    observer.observe(fieldset, { attributes: true, attributeFilter: ['disabled'] })
    return () => observer.disconnect()
  }, [])
  const bind = (node: HTMLDivElement | null) => {
    root.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) ref.current = node
  }

  // The picker holds the wall time in the convention's zone, so that its calendar's today is the
  // convention's; the zone itself is never shown.
  const zoned = (wall: string): ZonedDateTime | null => {
    const full = kind === 'date' ? `${wall}T00:00` : wall
    if (!WALL_TIME.test(full)) return null
    try {
      return parseZonedDateTime(`${full}[${timeZone}]`)
    } catch {
      return null
    }
  }
  const wall = (date: ZonedDateTime) =>
    kind === 'date'
      ? toCalendarDate(date).toString()
      : toCalendarDateTime(date).toString().slice(0, 16)

  // A date pasted whole fills every segment, where React Aria would type it into one.
  const paste = (event: ClipboardEvent) => {
    const read = readWallTime(event.clipboardData.getData('text/plain'), kind)
    if (!read) return
    event.preventDefault()
    onChange(read)
  }

  const label = kind === 'date' ? t`Choose a date` : t`Choose a date and time`
  return (
    <I18nProvider locale={locale}>
      <DatePicker
        {...field}
        ref={bind}
        value={zoned(value)}
        onChange={(date) => onChange(date ? wall(date) : '')}
        onBlur={() => onBlur?.()}
        placeholderValue={now(timeZone).set({ hour: 0, minute: 0, second: 0, millisecond: 0 })}
        granularity={kind === 'date' ? 'day' : 'minute'}
        hourCycle={24}
        hideTimeZone
        shouldForceLeadingZeros
        // With a time to choose below the calendar, a day picked leaves the popover open for it.
        shouldCloseOnSelect={kind === 'date'}
        isDisabled={disabled || inDisabledFieldset}
        isInvalid={invalid}
        className="w-full"
      >
        <Group
          onPaste={paste}
          className="flex h-8.5 w-full min-w-0 items-center rounded-lg border border-input bg-transparent pl-2.5 text-base transition-colors outline-none focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 data-disabled:cursor-not-allowed data-disabled:bg-input/50 data-disabled:opacity-50 data-invalid:border-destructive data-invalid:ring-3 data-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:data-invalid:border-destructive/50 dark:data-invalid:ring-destructive/40"
        >
          <DateInput className="flex flex-1 items-center">
            {(segment) => <DateSegment segment={segment} className={SEGMENT} />}
          </DateInput>
          <AriaButton
            aria-label={label}
            className={cn(buttonVariants({ variant: 'ghost', size: 'icon-xs' }), 'mr-1')}
          >
            <CalendarIcon />
          </AriaButton>
        </Group>
        <Popover
          placement="bottom end"
          className="rounded-lg bg-popover p-2.5 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden"
        >
          <Dialog aria-label={label} className="outline-hidden">
            <Calendar className="flex flex-col gap-2">
              <header className="flex items-center justify-between gap-1">
                <AriaButton
                  slot="previous"
                  aria-label={t`Previous month`}
                  className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
                >
                  <ChevronLeftIcon />
                </AriaButton>
                <Heading className="text-sm font-medium" />
                <AriaButton
                  slot="next"
                  aria-label={t`Next month`}
                  className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
                >
                  <ChevronRightIcon />
                </AriaButton>
              </header>
              <CalendarGrid className="border-collapse [&_th]:pb-1 [&_th]:text-[0.8rem] [&_th]:font-normal [&_th]:text-muted-foreground">
                {(date) => (
                  <CalendarCell
                    date={date}
                    // The convention's today: React Aria's own mark follows the browser's zone
                    // while the field is empty.
                    className={cn(
                      'flex size-8 items-center justify-center rounded-md text-sm tabular-nums outline-none data-disabled:opacity-50 data-focus-visible:ring-3 data-focus-visible:ring-ring/50 data-hovered:bg-muted data-outside-month:text-muted-foreground data-selected:bg-primary data-selected:text-primary-foreground',
                      isToday(date, timeZone) && 'font-bold',
                    )}
                  />
                )}
              </CalendarGrid>
            </Calendar>
            {kind === 'date-time' && <TimeBelowCalendar />}
          </Dialog>
        </Popover>
      </DatePicker>
    </I18nProvider>
  )
}

const SEGMENT =
  'rounded-sm px-px tabular-nums outline-none data-focused:bg-primary data-focused:text-primary-foreground data-placeholder:text-muted-foreground data-[type=literal]:px-0 data-[type=literal]:whitespace-pre'

/**
 * The time of the value below the calendar, as React Spectrum's date picker draws it: segments of
 * the hour and the minute, which set the picker's time and keep its day.
 */
function TimeBelowCalendar() {
  const { t } = useLingui()
  const state = useContext(DatePickerStateContext)
  if (!state) return null
  const label = t({
    message: 'Time',
    context: 'date field',
    comment: 'The time of a day, hour and minute, below the calendar of a date field',
  })
  return (
    <TimeField
      aria-label={label}
      value={state.timeValue}
      onChange={(time) => {
        if (time) state.setTimeValue(time)
      }}
      granularity="minute"
      hourCycle={24}
      hideTimeZone
      shouldForceLeadingZeros
      className="mt-2 flex items-center justify-between gap-2 border-t pt-2"
    >
      <span aria-hidden className="text-muted-foreground">
        {label}
      </span>
      <DateInput className="flex h-8.5 items-center rounded-lg border border-input px-2.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
        {(segment) => <DateSegment segment={segment} className={SEGMENT} />}
      </DateInput>
    </TimeField>
  )
}
