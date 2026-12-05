import { fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/** The group of a date field's segments, named by the label of its form field. */
export const dateField = (name: string | RegExp, scope: HTMLElement = document.body) =>
  within(scope).getByRole('group', { name })

/** Pastes a date, or a date and time, into a date field whole, as an org copying one does. */
export function pasteDate(name: string | RegExp, text: string, scope?: HTMLElement) {
  const [first] = within(dateField(name, scope)).getAllByRole('spinbutton')
  fireEvent.paste(first!, { clipboardData: { getData: () => text } })
}

/** Empties a date field, every segment of it, from its last segment back. */
export async function clearDate(name: string | RegExp, scope?: HTMLElement) {
  const all = within(dateField(name, scope)).getAllByRole('spinbutton')
  await userEvent.click(all.at(-1)!)
  await userEvent.keyboard('{Backspace}'.repeat(all.length * 5))
}

/** What a date field shows: its segments and the separators between them. */
export const shownDate = (name: string | RegExp, scope?: HTMLElement) =>
  dateField(name, scope).textContent?.replace(/[⁦-⁩]/g, '') ?? ''
