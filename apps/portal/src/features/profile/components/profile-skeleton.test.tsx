import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { ProfileSkeleton } from './profile-skeleton'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

describe('ProfileSkeleton', () => {
  it('draws one avatar circle, a name line and a text, hidden, with no status of its own', () => {
    const { container } = render(
      <I18nProvider i18n={i18n}>
        <ProfileSkeleton />
      </I18nProvider>,
    )

    expect(container.querySelectorAll('[data-slot=skeleton-avatar]')).toHaveLength(1)
    expect(container.querySelector('[data-slot=skeleton-avatar]')?.className).toContain(
      'rounded-full',
    )
    expect(container.querySelectorAll('[data-slot=skeleton-name]')).toHaveLength(1)
    expect(container.querySelectorAll('[data-slot=skeleton-text]')).toHaveLength(1)
    expect(screen.queryByRole('status')).toBeNull()
    expect(container.querySelector('[aria-hidden=true]')).not.toBeNull()
  })
})
