import { pgTable, uuid } from 'drizzle-orm/pg-core'
import { describe, expect, it } from 'vitest'
import {
  CONVENTION_LINK_PREVIEW_KIND,
  defineKinds,
  EDITION_LINK_PREVIEW_KIND,
  FILE_KINDS,
  type FileKind,
  LOGO_KIND,
  MAX_VARIANTS,
  PARTNER_LOGO_KIND,
} from './kinds'

const holders = pgTable('holders', { fileId: uuid() })

const pdfKind: FileKind = {
  name: 'terms',
  owner: 'convention',
  types: ['application/pdf'],
  pointer: holders.fileId,
}

const pictureKind: FileKind = {
  name: 'picture',
  owner: 'edition',
  types: ['image/jpeg', 'image/png', 'image/webp'],
  pointer: holders.fileId,
  variants: {
    thumb: { width: 160, height: 160, fit: 'cover', withUpload: true },
    large: { width: 1600, height: 1600, fit: 'inside' },
  },
}

describe('defineKinds', () => {
  it('holds the kinds by their names', () => {
    const kinds = defineKinds([pdfKind, pictureKind])
    expect(kinds.get('terms')).toBe(pdfKind)
    expect(kinds.get('picture')).toBe(pictureKind)
  })

  it('holds a kind of images that asks a least size and a variant in JPEG', () => {
    const banner: FileKind = {
      ...pictureKind,
      name: 'banner',
      minImage: { width: 1200, height: 630 },
      variants: { large: { width: 1200, height: 630, fit: 'cover', format: 'jpeg' } },
    }

    expect(defineKinds([banner]).get('banner')).toBe(banner)
  })

  it.each<[string, FileKind[]]>([
    ['two kinds of one name', [pdfKind, { ...pdfKind, types: ['image/png'] }]],
    ['a name that is not lowercase words', [{ ...pdfKind, name: 'Terms of sale' }]],
    ['a kind that takes no type', [{ ...pdfKind, types: [] }]],
    ['a type the storage does not keep', [{ ...pdfKind, types: ['image/svg+xml' as 'image/png'] }]],
    ['a limit above 15 MB', [{ ...pdfKind, maxSize: 15 * 1024 * 1024 + 1 }]],
    ['a limit that is not positive', [{ ...pdfKind, maxSize: 0 }]],
    [
      'variants of a kind that takes no image',
      [{ ...pdfKind, variants: { thumb: { width: 10, height: 10, fit: 'inside' } } }],
    ],
    ['a kind of images without variants', [{ ...pictureKind, variants: {} }]],
    [
      'more variants than a kind may have',
      [
        {
          ...pictureKind,
          variants: Object.fromEntries(
            Array.from({ length: MAX_VARIANTS + 1 }, (_, i) => [
              `v${i}`,
              { width: 10 + i, height: 10, fit: 'inside' as const },
            ]),
          ),
        },
      ],
    ],
    [
      'a variant named as the master',
      [{ ...pictureKind, variants: { master: { width: 10, height: 10, fit: 'inside' } } }],
    ],
    [
      'a variant larger than a master',
      [{ ...pictureKind, variants: { huge: { width: 4097, height: 10, fit: 'inside' } } }],
    ],
    [
      'a variant with no size',
      [{ ...pictureKind, variants: { none: { width: 0, height: 10, fit: 'cover' } } }],
    ],
    [
      'a least size of a kind that takes no image',
      [{ ...pdfKind, minImage: { width: 10, height: 10 } }],
    ],
    [
      'a least size larger than a master',
      [{ ...pictureKind, minImage: { width: 4097, height: 10 } }],
    ],
    ['a least size of no pixel', [{ ...pictureKind, minImage: { width: 10, height: 0 } }]],
  ])('refuses %s', (_, kinds) => {
    expect(() => defineKinds(kinds)).toThrow()
  })
})

// docs/specs/0018-edition-partners.md, Files: each size of a partner shows its own variant, drawn
// at twice the place the edition's page gives its logo.
describe("the variants of a partner's logo", () => {
  it('hold twice the place of each size of a partner', () => {
    const kind = FILE_KINDS.find((entry) => entry.name === PARTNER_LOGO_KIND)

    expect(kind?.variants).toEqual({
      small: { width: 280, height: 210, fit: 'inside', withUpload: true },
      medium: { width: 400, height: 300, fit: 'inside' },
      large: { width: 640, height: 480, fit: 'inside' },
    })
  })
})

// docs/specs/0024-link-previews.md, Files: a picture of at least 1200 × 630, cropped to it as a
// JPEG with the upload, and the logo as a JPEG for a link with no picture of its own.
describe('the pictures of link previews', () => {
  it.each([
    [CONVENTION_LINK_PREVIEW_KIND, 'convention'],
    [EDITION_LINK_PREVIEW_KIND, 'edition'],
  ])(
    '%s is a picture of the %s, at least 1200 × 630, shown as a JPEG of that size',
    (name, owner) => {
      const kind = FILE_KINDS.find((entry) => entry.name === name)

      expect(kind).toMatchObject({
        owner,
        types: ['image/jpeg', 'image/png', 'image/webp'],
        maxSize: 5 * 1024 * 1024,
        minImage: { width: 1200, height: 630 },
        variants: {
          large: { width: 1200, height: 630, fit: 'cover', format: 'jpeg', withUpload: true },
        },
      })
    },
  )

  it('show the logo as a JPEG within 600 × 600, made by its first read', () => {
    const logo = FILE_KINDS.find((entry) => entry.name === LOGO_KIND)

    expect(logo?.variants?.preview).toEqual({
      width: 600,
      height: 600,
      fit: 'inside',
      format: 'jpeg',
    })
  })
})
