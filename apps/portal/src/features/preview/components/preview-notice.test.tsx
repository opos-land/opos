import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { PreviewNotice } from './preview-notice'

// Each page shown before it is public says so
// (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, P2).

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const show = (props: Parameters<typeof PreviewNotice>[0]) =>
  renderWithProviders(<PreviewNotice {...props} />)

describe('PreviewNotice', () => {
  it('says an edition is not published and only its organizers see it', () => {
    show({ unpublished: true })

    expect(screen.getByRole('status').textContent).toBe(
      'This edition is not published. Only its organizers see this page.',
    )
  })

  it('says a shop is not open and only the organizers see its offer', () => {
    show({ shopClosed: true })

    expect(screen.getByRole('status').textContent).toBe(
      'The shop is not open yet. Only the organizers see its offer, and nothing can be ordered.',
    )
  })

  // docs/adr/0163-preview-a-shop-at-a-moment-its-orgs-choose.md
  it('names the moment to come a shop is shown at, also with nothing else to say', () => {
    show({ moment: 'Mar 1, 2027, 1:00 AM' })

    expect(screen.getByRole('status').textContent).toBe(
      'The offer is shown as it stands on Mar 1, 2027, 1:00 AM.',
    )
  })

  it('says both on the shop of an unpublished edition', () => {
    show({ unpublished: true, shopClosed: true })

    expect(screen.getByRole('status').textContent).toBe(
      'This edition is not published. Only its organizers see this page.' +
        'The shop is not open yet. Only the organizers see its offer, and nothing can be ordered.',
    )
  })

  it('says nothing on a page anyone sees', () => {
    show({})

    expect(screen.queryByRole('status')).toBeNull()
  })
})
