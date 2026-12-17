import { i18n } from '@lingui/core'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../test/render'
import { IrreversibleAction } from './irreversible-action'

const view = (onConfirm: () => Promise<unknown>) => {
  renderWithProviders(
    <IrreversibleAction
      label="Delete"
      title="Delete the edition Edition 2026?"
      action="Delete the edition"
      onConfirm={onConfirm}
    >
      Its programme items go with it.
    </IrreversibleAction>,
  )
  return userEvent.setup()
}

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

describe('IrreversibleAction', () => {
  it('asks in a modal, saying what happens and that it cannot be undone, before acting', async () => {
    const onConfirm = vi.fn(() => Promise.resolve())
    const user = view(onConfirm)

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    const dialog = screen.getByRole('alertdialog', { name: 'Delete the edition Edition 2026?' })
    expect(dialog.textContent).toContain('Its programme items go with it.')
    expect(dialog.textContent).toContain('This action cannot be undone.')
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('does nothing when cancelled', async () => {
    const onConfirm = vi.fn(() => Promise.resolve())
    const user = view(onConfirm)

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('acts once confirmed, holds the modal while it runs and closes it after', async () => {
    let finish = () => {}
    const onConfirm = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
    const user = view(onConfirm)

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Delete the edition' }))

    expect(onConfirm).toHaveBeenCalledOnce()
    expect(
      within(dialog).getByRole('button', { name: 'Delete the edition' }).hasAttribute('disabled'),
    ).toBe(true)
    finish()
    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  })

  it('closes the modal after a failure too, which its notification tells', async () => {
    const onConfirm = vi.fn(() => Promise.reject(new Error('refused')))
    const user = view(onConfirm)

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete the edition' }),
    )

    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDefined()
  })

  // The modal's button carries the warning; the one that opens it is quiet, or the form's main
  // button when the action is what the form is for.
  it('opens from a quiet button and acts from a filled one', async () => {
    const user = view(() => Promise.resolve())

    const trigger = screen.getByRole('button', { name: 'Delete' })
    expect(trigger.className).toMatch(/(^|\s)border-destructive(\s|$)/)
    expect(trigger.className).not.toMatch(/(^|\s)bg-destructive(\s|$)/)
    await user.click(trigger)
    const act = within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Delete the edition',
    })
    expect(act.className).toMatch(/(^|\s)bg-destructive(\s|$)/)
  })

  it("opens from the form's main button when it is the form's action", () => {
    renderWithProviders(
      <IrreversibleAction
        primary
        label="Replace"
        title="Replace the credentials?"
        action="Replace the credentials"
        onConfirm={() => Promise.resolve()}
      >
        The credentials stored now go.
      </IrreversibleAction>,
    )

    const trigger = screen.getByRole('button', { name: 'Replace' })
    expect(trigger.className).toMatch(/(^|\s)bg-primary(\s|$)/)
    expect(trigger.className).not.toMatch(/(^|\s)(text|border)-destructive(\s|$)/)
  })
})
