import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useScrollToPart } from './use-scroll-to-part'

// A link to a part of a page, such as the shop's footer to an edition's questions
// (docs/specs/0019-edition-faq.md, D4), lands on that part once the page has drawn it.

const scrolled = vi.fn<(this: Element) => void>()

function Page({ shown }: { shown: boolean }) {
  useScrollToPart()
  return (
    <>
      <div id="about">About</div>
      {shown && <div id="questions">Questions</div>}
    </>
  )
}

const at = (path: string, shown: boolean) => (
  <MemoryRouter initialEntries={[path]}>
    <Page shown={shown} />
  </MemoryRouter>
)

beforeEach(() => {
  scrolled.mockReset()
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.call(this)
  }
})

afterEach(cleanup)

describe('scrolling to a part of the page', () => {
  it('waits for the part the address names, and scrolls to it once', async () => {
    const path = '/conventions/a/2027#questions'
    const { rerender } = render(at(path, false))
    expect(scrolled).not.toHaveBeenCalled()

    rerender(at(path, true))
    await vi.waitFor(() => expect(scrolled).toHaveBeenCalledTimes(1))
    expect(scrolled.mock.contexts[0]).toBe(document.getElementById('questions'))

    rerender(at(path, true))
    expect(scrolled).toHaveBeenCalledTimes(1)
  })

  it('scrolls nowhere without a part in the address', () => {
    render(at('/conventions/a/2027', true))

    expect(scrolled).not.toHaveBeenCalled()
  })
})
