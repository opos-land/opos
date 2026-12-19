import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { type NoticeKind } from '@opos/contract'
import { cleanup, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { TicketTypeNotice } from './ticket-type-notice'

/** The path of a Material Symbol as the icon set ships it. */
const shipped = (name: string) =>
  /\bd="([^"]+)"/.exec(
    readFileSync(
      createRequire(import.meta.url).resolve(`@material-symbols/svg-400/rounded/${name}.svg`),
      'utf8',
    ),
  )![1]

const view = (notice: string, kind: NoticeKind) =>
  render(
    <I18nProvider i18n={i18n}>
      <TicketTypeNotice notice={notice} kind={kind} />
    </I18nProvider>,
  )

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

// docs/specs/0033-ticket-type-notice.md, N3 to N5.
describe('TicketTypeNotice', () => {
  it.each([
    ['info', 'Information', 'info', 'info'],
    ['warning', 'Warning', 'warning', 'warning'],
    ['caution', 'Caution', 'report', 'destructive'],
  ] as const)(
    'draws a notice of the kind %s as a note named "%s", with its icon and colour',
    (kind, name, icon, colour) => {
      view('Wait with **buying** it.', kind)

      const note = screen.getByRole('note', { name })
      expect(note.querySelector('svg path')!.getAttribute('d')).toBe(shipped(icon))
      expect(note.className).toContain(`bg-${colour}/10`)
      expect(within(note).getByText('buying').tagName).toBe('STRONG')
      expect(within(note).queryByText(name)).toBeNull()
    },
  )

  it('draws nothing for an empty notice', () => {
    const { container } = view('', 'warning')
    expect(container.innerHTML).toBe('')
  })
})
