import { describe, expect, it } from 'vitest'
import { contract } from './index'
import {
  LINK_PREVIEW_IMAGE,
  MAX_LINK_PREVIEW_IMAGE_SIZE,
  setLinkPreviewSchema,
  shownLinkPreview,
} from './link-previews'

const refused = (result: { success: boolean }) => expect(result.success).toBe(false)

// docs/specs/0024-link-previews.md, D1.
describe('setLinkPreviewSchema', () => {
  it('takes one line of up to 200 characters, trimmed, and none', () => {
    expect(setLinkPreviewSchema.parse({ description: '  Trzy dni gier  ' })).toEqual({
      description: 'Trzy dni gier',
    })
    expect(setLinkPreviewSchema.parse({ description: 'o'.repeat(200) }).description).toHaveLength(
      200,
    )
    expect(setLinkPreviewSchema.parse({ description: null })).toEqual({ description: null })
  })

  it.each([
    ['an empty description', ''],
    ['a blank one', '   '],
    ['one over 200 characters', 'o'.repeat(201)],
    ['one of two lines', 'Trzy dni\ngier'],
  ])('refuses %s', (_, description) => {
    refused(setLinkPreviewSchema.safeParse({ description }))
  })

  it('refuses a field it does not know', () => {
    refused(setLinkPreviewSchema.safeParse({ description: null, title: 'Mine' }))
  })
})

// docs/specs/0024-link-previews.md, L4 and L5.
describe('shownLinkPreview', () => {
  const own = (description: string | null, image: string | null) => ({ description, image })

  it("shows a page's own description and picture first", () => {
    expect(
      shownLinkPreview('shop', {
        convention: own('Konwent', 'c'),
        edition: own('Edycja', 'e'),
        shop: own('Sklep', 's'),
      }),
    ).toEqual({ description: 'Sklep', image: { from: 'shop', image: 's' } })
  })

  it("shows the edition's page's in place of the shop's, and the convention's picture after", () => {
    const pages = {
      convention: own('Konwent', 'c'),
      edition: own('Edycja', null),
      shop: own(null, null),
    }

    expect(shownLinkPreview('shop', pages)).toEqual({
      description: 'Edycja',
      image: { from: 'convention', image: 'c' },
    })
    expect(shownLinkPreview('edition', { ...pages, edition: own(null, 'e') })).toEqual({
      description: null,
      image: { from: 'edition', image: 'e' },
    })
  })

  it("never shows the convention's description on an edition's pages", () => {
    expect(
      shownLinkPreview('edition', { convention: own('Konwent', null), edition: own(null, null) }),
    ).toEqual({ description: null, image: null })
    expect(shownLinkPreview('convention', { convention: own('Konwent', null) })).toEqual({
      description: 'Konwent',
      image: null,
    })
  })

  it('leaves out a page the caller does not give', () => {
    expect(shownLinkPreview('shop', { edition: own(null, 'e') })).toEqual({
      description: null,
      image: { from: 'edition', image: 'e' },
    })
  })
})

describe('the routes of link previews', () => {
  it('take a picture of up to 5 MB, at least 1200 × 630', () => {
    expect(MAX_LINK_PREVIEW_IMAGE_SIZE).toBe(5 * 1024 * 1024)
    expect(LINK_PREVIEW_IMAGE).toEqual({ width: 1200, height: 630 })
    for (const page of [
      contract.linkPreviews.convention,
      contract.linkPreviews.edition,
      contract.linkPreviews.shop,
    ]) {
      expect(page.putImage['~orpc'].meta).toMatchObject({
        takesFile: { maxSize: MAX_LINK_PREVIEW_IMAGE_SIZE },
      })
    }
  })
})
