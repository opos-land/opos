# 0147. Enter a date in React Aria's date picker, beside shadcn/ui

- Status: Accepted
- Date: 2026-12-05

## Context

Every date and time of the panel, from the start of an edition to the end of a scanner, was the
browser's own `datetime-local` field, and the filter of orders its `date` field. Each browser draws
that field its own way. An org who used it reported two faults: a date and time copied from
elsewhere cannot be pasted into it whole, and the hours go round, the arrow keys taking 23 to 00
without moving the day.

The team asked for the proven parts of the React ecosystem in place of the browser's field, and
for the standard way of entering a date rather than one shaped by a single report. That standard is
the segmented field: day, month, year, hour and minute each a spin button, as the browser's field,
React Aria and MUI X draw it. A segment stepped past its end wraps within itself; that is the
spin button's pattern, which the second fault reports, and it stays. None of these fields pastes a
date whole by itself but MUI X's, which comes with Material UI. Base UI, which the screens are built
on, has no date field yet, and shadcn/ui has none that is not the browser's own.

## Decision

- A date, a time of a day or both are entered in React Aria's `DatePicker`: segments in the order
  and on the 24-hour clock of the interface language, `pl-PL` for Polish and `en-GB` for English,
  and a calendar in a popover. With a time to choose, the popover holds the hour and the minute
  below the calendar and stays open once a day is picked, as React Spectrum's date picker does. React Aria Components is the one headless library beside Base UI,
  for the date fields alone, an exception to
  [0105](0105-build-the-frontends-from-shadcn-ui-with-a-look-the-team-designs-itself.md); they are
  styled through the same tokens.
- The fields are `DateField` and `DateTimeField` of the panel's `shared/ui`. They hold the value the
  browser's fields held, the wall time of the convention's zone that `fromZonedWallTime` reads, so
  every form keeps its own checks. The picker holds it as a time of the convention's zone, never
  shown, so that its calendar opens on the convention's day and not the browser's.
- A date or a date and time pasted whole fills every segment: the field reads the text with
  `parse` of date-fns, in Polish order and in ISO, never with slashes, whose order of day and month
  tells nothing, and in UTC, so that a time the browser's zone skips keeps its reading. React Aria
  alone would type the pasted text into one segment.
- A field follows a disabled fieldset as the browser's fields do, which React Aria's segments do not
  by themselves.
- React Aria's own translations name the segments and announce the calendar's days; the button that
  opens the calendar, the buttons of its months and the label of the time below it are the panel's
  messages. The calendar marks the convention's today.
- `src/app/date-fields.test.ts` refuses a browser's own date or time field in the panel. The portal
  and the admin application take no date typed today; one that does uses the same fields.

## Alternatives

- **The browser's own fields.** No date pasted whole, and a look and a format each browser draws
  its own way.
- **A text field with a calendar and a list of times.** Built first: it took any date pasted or
  copied whole and wrapped no hour. Turned down for the standard pattern: free text that names no
  date needs an error on every form, and the field was a composition of the team's own.
- **MUI X's date pickers.** They paste a date whole, but they come with Material UI and its styling
  engine, a second design system beside shadcn/ui.
- **react-datepicker.** A text field with its own look and stylesheet outside shadcn/ui.
- **The shadcn/ui calendar with a time.** Its time is the browser's own `time` field.

## Consequences

- An hour stepped past 23 wraps to 00 without moving the day, as in every segmented field; a day
  is changed in its own segment or in the calendar.
- A date is pasted whole into any date field; copying one out of the segments copies no whole date.
- A field with only some of its segments cleared keeps its last whole value, React Aria's rule:
  only a field cleared of every segment is empty.
- While a field is empty, React Aria announces the browser's today, not the convention's, which it
  takes from a value alone; the mark the calendar draws is the convention's.
- The panel depends on react-aria-components, @internationalized/date, date-fns and @date-fns/tz.
- A test fills a date field by pasting into it or typing into its segments, not by setting a
  value; `test/date-field.ts` of the panel and `typeDate` of the e2e fixtures do it.
