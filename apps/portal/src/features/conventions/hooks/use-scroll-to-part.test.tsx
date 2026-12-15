import { i18n } from '@lingui/core'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { useScrollToPart } from './use-scroll-to-part'

// A link to a part of a page, such as the shop's footer to an edition's questions
// (docs/specs/0019-edition-faq.md, D4), lands on that part once the page has drawn it.

const scrolled = vi.fn<(this: Element) => void>()

function Page({ shown, part }: { shown: boolean; part?: string | null }) {
  useScrollToPart(part)
  return (
    <>
      <div id="about">About</div>
      {shown && <div id="questions">Questions</div>}
    </>
  )
}

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  scrolled.mockReset()
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.call(this)
  }
})

afterEach(cleanup)

describe('scrolling to a part of the page', () => {
  it('waits for the part the address names, and scrolls to it once', async () => {
    const path = '/a/2027#questions'
    const { rerender } = renderWithProviders(<Page shown={false} />, { url: path })
    expect(scrolled).not.toHaveBeenCalled()

    rerender(<Page shown />)
    await vi.waitFor(() => expect(scrolled).toHaveBeenCalledTimes(1))
    expect(scrolled.mock.contexts[0]).toBe(document.getElementById('questions'))

    rerender(<Page shown />)
    expect(scrolled).toHaveBeenCalledTimes(1)
  })

  it('scrolls nowhere without a part in the address', () => {
    renderWithProviders(<Page shown />, { url: '/a/2027' })

    expect(scrolled).not.toHaveBeenCalled()
  })

  // docs/specs/0030-shop-verification-link.md, V9: the `#` of a verification link holds its token.
  it('scrolls to the part the page names, and not to the `#` of the address', () => {
    renderWithProviders(<Page shown part="questions" />, { url: '/verify#questions' })
    expect(scrolled.mock.contexts[0]).toBe(document.getElementById('questions'))
  })

  it('scrolls nowhere for a page that names none, whatever the `#` holds', () => {
    renderWithProviders(<Page shown part={null} />, { url: '/verify#about' })

    expect(scrolled).not.toHaveBeenCalled()
  })
})
