import { describe, expect, it } from 'vitest'
import {
  ageBandSettingsSchema,
  consentSchema,
  createConsentSchema,
  createDocumentSchema,
  DOCUMENT_KINDS,
  DOCUMENT_TYPES,
  documentSchema,
  editionShopSchema,
  MAX_DOCUMENT_SIZE,
  REQUIRED_DOCUMENT_KINDS,
  SHOP_CONDITIONS,
  updateConsentSchema,
  updateDocumentSchema,
  updateEditionShopSchema,
} from './edition-shop'
import { errorCodes } from './errors'
import { MAX_FILE_SIZE } from './files'
import { contract } from './index'

const refused = (result: { success: boolean }) => expect(result.success).toBe(false)

const noSettings = {
  child: { blocked: false, message: null },
  teen: { blocked: false, message: null },
  adult: { blocked: false, message: null },
  senior: { blocked: false, message: null },
}

describe('the shop of an edition', () => {
  it('asks for the provider account, the details of the seller and two documents to open', () => {
    expect([...SHOP_CONDITIONS]).toEqual([
      'provider-account',
      'seller-details',
      'shop-terms',
      'privacy-policy',
    ])
    expect(Object.keys(editionShopSchema.shape.conditions.shape)).toEqual([...SHOP_CONDITIONS])
  })

  // The conditions are a yes or a no each: an org with the tickets permission alone learns no
  // more of the convention's provider account and seller's details.
  it('answers each condition as a yes or a no, and nothing of what stands behind it', () => {
    expect(Object.keys(editionShopSchema.shape).sort()).toEqual([
      'ageBandSettings',
      'ageBands',
      'conditions',
      'guardianConsentFormUrl',
      'merchOnlyEnabled',
      'merchPreorderDeadline',
      'open',
      'openedAt',
      'openingHours',
      'pickupInformation',
      'reminderDaysBefore',
      'reminderDueAt',
      'reminderSentAt',
      'salesClosedMessage',
      // docs/specs/0023-test-a-shop-with-a-test-account.md: whether the test account is ready is
      // a yes or a no too.
      'testAccountReady',
      'testOrders',
      'testing',
      'testingSince',
    ])
    refused(
      editionShopSchema.safeParse({
        open: false,
        openedAt: null,
        testing: false,
        testingSince: null,
        testAccountReady: true,
        testOrders: 0,
        ageBands: null,
        ageBandSettings: noSettings,
        guardianConsentFormUrl: null,
        merchPreorderDeadline: null,
        merchOnlyEnabled: false,
        salesClosedMessage: null,
        pickupInformation: null,
        openingHours: null,
        reminderDaysBefore: null,
        reminderDueAt: null,
        reminderSentAt: null,
        conditions: {
          'provider-account': 'fake',
          'seller-details': true,
          'shop-terms': true,
          'privacy-policy': true,
        },
      }),
    )
  })

  // docs/specs/0019-edition-faq.md, F1: the questions on the edition's page take its place.
  it('takes no address of an FAQ', () => {
    refused(updateEditionShopSchema.safeParse({ faqUrl: 'https://convention.test/faq' }))
    refused(updateEditionShopSchema.safeParse({ faqUrl: null }))
    expect(updateEditionShopSchema.parse({})).toEqual({})
  })

  // What an edition sets for its whole catalog (docs/specs/0003-catalog.md).
  it('takes the two ages that divide child, teen and adult together, the second above the first', () => {
    const ages = { ageBands: { teenFromAge: 13, adultFromAge: 18 } }

    expect(updateEditionShopSchema.parse(ages)).toEqual(ages)
    expect(updateEditionShopSchema.parse({ ageBands: null })).toEqual({ ageBands: null })
    refused(updateEditionShopSchema.safeParse({ ageBands: { teenFromAge: 13 } }))
    refused(updateEditionShopSchema.safeParse({ ageBands: { teenFromAge: 18, adultFromAge: 18 } }))
    refused(updateEditionShopSchema.safeParse({ ageBands: { teenFromAge: 0, adultFromAge: 18 } }))
    refused(updateEditionShopSchema.safeParse({ ageBands: { teenFromAge: 13, adultFromAge: 151 } }))
  })

  // docs/specs/0026-age-band-messages-and-blocks.md, A1: a third age, above the adult's, makes the
  // senior band.
  it('takes a senior age above the adult age, at most 150, or none', () => {
    const ages = { teenFromAge: 13, adultFromAge: 18 }

    expect(updateEditionShopSchema.parse({ ageBands: { ...ages, seniorFromAge: 65 } })).toEqual({
      ageBands: { ...ages, seniorFromAge: 65 },
    })
    expect(updateEditionShopSchema.parse({ ageBands: { ...ages, seniorFromAge: null } })).toEqual({
      ageBands: { ...ages, seniorFromAge: null },
    })
    // Left out, it is none.
    expect(
      updateEditionShopSchema.parse({ ageBands: ages }).ageBands?.seniorFromAge ?? null,
    ).toBeNull()
    refused(updateEditionShopSchema.safeParse({ ageBands: { ...ages, seniorFromAge: 18 } }))
    refused(updateEditionShopSchema.safeParse({ ageBands: { ...ages, seniorFromAge: 17 } }))
    refused(updateEditionShopSchema.safeParse({ ageBands: { ...ages, seniorFromAge: 151 } }))
    refused(updateEditionShopSchema.safeParse({ ageBands: { ...ages, seniorFromAge: 65.5 } }))
    expect(
      updateEditionShopSchema.parse({ ageBands: { ...ages, seniorFromAge: 150 } }).ageBands,
    ).toMatchObject({ seniorFromAge: 150 })
  })

  // A3 and A4.
  it('holds a setting for each of the four age bands, a band with nothing set unblocked', () => {
    expect(Object.keys(ageBandSettingsSchema.shape)).toEqual(['child', 'teen', 'adult', 'senior'])
    expect(ageBandSettingsSchema.safeParse(noSettings).success).toBe(true)
    refused(ageBandSettingsSchema.safeParse({ child: noSettings.child }))
    expect(Object.keys(editionShopSchema.shape.ageBandSettings.shape)).toEqual([
      'child',
      'teen',
      'adult',
      'senior',
    ])
  })

  it('takes the settings of some bands, a message trimmed to 1000 characters, a blocked band with its message', () => {
    const set = {
      ageBandSettings: {
        child: { blocked: true, message: ' Children enter free. ' },
        senior: { blocked: false, message: null },
      },
    }

    expect(updateEditionShopSchema.parse(set)).toEqual({
      ageBandSettings: {
        child: { blocked: true, message: 'Children enter free.' },
        senior: { blocked: false, message: null },
      },
    })
    expect(updateEditionShopSchema.parse({ ageBandSettings: {} })).toEqual({ ageBandSettings: {} })
    refused(
      updateEditionShopSchema.safeParse({
        ageBandSettings: { child: { blocked: true, message: null } },
      }),
    )
    refused(
      updateEditionShopSchema.safeParse({
        ageBandSettings: { child: { blocked: true, message: ' ' } },
      }),
    )
    refused(
      updateEditionShopSchema.safeParse({
        ageBandSettings: { teen: { blocked: false, message: ' ' } },
      }),
    )
    refused(
      updateEditionShopSchema.safeParse({
        ageBandSettings: { teen: { blocked: false, message: 'm'.repeat(1001) } },
      }),
    )
    refused(
      updateEditionShopSchema.safeParse({
        ageBandSettings: { elder: { blocked: false, message: null } },
      }),
    )
    refused(updateEditionShopSchema.safeParse({ ageBandSettings: { teen: { message: 'x' } } }))
  })

  it('takes the consent form as a page on the web, the deadline as a moment and a trimmed message', () => {
    const set = {
      guardianConsentFormUrl: 'https://convention.test/consent.pdf',
      merchPreorderDeadline: '2027-05-01T21:59:59.000Z',
      merchOnlyEnabled: true,
    }

    expect(updateEditionShopSchema.parse({ ...set, salesClosedMessage: ' Soon. ' })).toEqual({
      ...set,
      salesClosedMessage: 'Soon.',
    })
    refused(updateEditionShopSchema.safeParse({ guardianConsentFormUrl: 'file:///consent.pdf' }))
    refused(updateEditionShopSchema.safeParse({ merchPreorderDeadline: 'May' }))
    refused(updateEditionShopSchema.safeParse({ salesClosedMessage: ' ' }))
    refused(updateEditionShopSchema.safeParse({ salesClosedMessage: 'm'.repeat(1001) }))
  })

  // docs/specs/0011-pre-edition-reminder.md, R1 and R5: the days before the edition its reminder
  // goes out, and the opening hours it tells. When it went out is nobody's to set.
  it('takes the days of the reminder, from 1 to 60 or none, and the opening hours as a text', () => {
    expect(
      updateEditionShopSchema.parse({ reminderDaysBefore: 3, openingHours: ' Daily, 10 to 20. ' }),
    ).toEqual({ reminderDaysBefore: 3, openingHours: 'Daily, 10 to 20.' })
    expect(updateEditionShopSchema.parse({ reminderDaysBefore: null, openingHours: null })).toEqual(
      { reminderDaysBefore: null, openingHours: null },
    )
    for (const body of [
      { reminderDaysBefore: 0 },
      { reminderDaysBefore: 61 },
      { reminderDaysBefore: 2.5 },
      { openingHours: ' ' },
      { openingHours: 'h'.repeat(1001) },
      { reminderSentAt: '2027-01-01T00:00:00.000Z' },
      { reminderDueAt: '2027-01-01T00:00:00.000Z' },
    ]) {
      refused(updateEditionShopSchema.safeParse(body))
    }
  })

  // docs/specs/0009-buyer-self-service.md, K7: where and when merchandise is handed over.
  it('takes the pick-up information as a text of up to 1000 characters, or none', () => {
    expect(
      updateEditionShopSchema.parse({ pickupInformation: ' At the desk in hall A. ' }),
    ).toEqual({ pickupInformation: 'At the desk in hall A.' })
    expect(updateEditionShopSchema.parse({ pickupInformation: null })).toEqual({
      pickupInformation: null,
    })
    refused(updateEditionShopSchema.safeParse({ pickupInformation: ' ' }))
    refused(updateEditionShopSchema.safeParse({ pickupInformation: 'p'.repeat(1001) }))
  })

  it.each([
    ['an address that is no link', { guardianConsentFormUrl: 'consent' }],
    ['a link a browser would run', { guardianConsentFormUrl: 'javascript:alert(1)' }],
    ['a link to a file of the device', { guardianConsentFormUrl: 'file:///etc/passwd' }],
    [
      'a link over 2000 characters',
      { guardianConsentFormUrl: `https://convention.test/${'a'.repeat(2000)}` },
    ],
    ['the moment it was opened', { openedAt: '2027-06-01T08:00:00.000Z' }],
  ])('refuses %s', (_, body) => {
    refused(updateEditionShopSchema.safeParse(body))
  })
})

describe('a legal document', () => {
  it('is of a kind OPOS knows, two of which opening the shop asks for', () => {
    expect([...DOCUMENT_KINDS]).toEqual(['shop-terms', 'privacy-policy', 'edition-rules', 'other'])
    expect([...REQUIRED_DOCUMENT_KINDS]).toEqual(['shop-terms', 'privacy-policy'])
  })

  it('takes its versions as a PDF alone, within what the storage keeps', () => {
    expect([...DOCUMENT_TYPES]).toEqual(['application/pdf'])
    expect(MAX_DOCUMENT_SIZE).toBeLessThanOrEqual(MAX_FILE_SIZE)
  })

  it('is added with a kind and a trimmed title', () => {
    expect(createDocumentSchema.parse({ kind: 'shop-terms', title: ' Terms ' })).toEqual({
      kind: 'shop-terms',
      title: 'Terms',
    })
  })

  it.each([
    ['a kind OPOS does not know', { kind: 'cookies', title: 'Cookies' }],
    ['an empty title', { kind: 'other', title: ' ' }],
    ['a title over 200 characters', { kind: 'other', title: 't'.repeat(201) }],
    ['a field of its own', { kind: 'other', title: 'Rules', hidden: true }],
  ])('is not added with %s', (_, body) => {
    refused(createDocumentSchema.safeParse(body))
  })

  it('keeps its kind: a change names its title and whether the shop shows it', () => {
    expect(Object.keys(updateDocumentSchema.shape).sort()).toEqual(['hidden', 'title'])
    refused(updateDocumentSchema.safeParse({ kind: 'other' }))
  })

  it('answers its versions with the name and size of their files, and no place in the bucket', () => {
    expect(Object.keys(documentSchema.shape.versions.element.shape).sort()).toEqual([
      'file',
      'id',
      'number',
      'publishedAt',
    ])
    expect(Object.keys(documentSchema.shape.versions.element.shape.file.shape).sort()).toEqual([
      'name',
      'size',
    ])
  })

  it('has no route that changes or removes a published version', () => {
    const routes = Object.values(contract.shop.documents).map(
      (procedure) => procedure['~orpc'].route,
    )
    const ofVersions = routes.filter((route) => route.path?.includes('/versions'))

    expect(ofVersions.map((route) => [route.method, route.path])).toEqual([
      ['POST', '/editions/{editionId}/documents/{documentId}/versions'],
    ])
  })
})

describe('a consent', () => {
  it('is added with its sentence and whether it is required, and may link a document', () => {
    expect(createConsentSchema.parse({ text: ' I accept. ', isRequired: true })).toEqual({
      text: 'I accept.',
      isRequired: true,
    })
    expect(
      createConsentSchema.safeParse({
        text: 'I accept',
        isRequired: false,
        documentId: '0198c1a0-0000-7000-8000-000000000001',
      }).success,
    ).toBe(true)
  })

  it.each([
    ['an empty sentence', { text: ' ', isRequired: true }],
    ['a sentence over 1000 characters', { text: 's'.repeat(1001), isRequired: true }],
    ['no word on whether it is required', { text: 'I accept' }],
    ['a place of its own choosing', { text: 'I accept', isRequired: true, position: 1 }],
  ])('is not added with %s', (_, body) => {
    refused(createConsentSchema.safeParse(body))
  })

  // A column that points at another row is set with its row and never changed: a consent that
  // should link another document is a new consent.
  it('links its document for good: a change names no document', () => {
    expect(Object.keys(updateConsentSchema.shape).sort()).toEqual([
      'hidden',
      'isRequired',
      'position',
      'text',
    ])
    refused(updateConsentSchema.safeParse({ documentId: null }))
    refused(updateConsentSchema.safeParse({ documentId: '0198c1a0-0000-7000-8000-000000000001' }))
  })

  it('moves to a place counted from 1', () => {
    expect(updateConsentSchema.parse({ position: 3 })).toEqual({ position: 3 })
    refused(updateConsentSchema.safeParse({ position: 0 }))
    refused(updateConsentSchema.safeParse({ position: 1.5 }))
  })

  // An org is told before it tries: the sentence of a consent an order accepted stays.
  it('answers its place, its document, whether the shop shows it and whether an order accepted it', () => {
    expect(Object.keys(consentSchema.shape).sort()).toEqual([
      'accepted',
      'documentId',
      'editionId',
      'hidden',
      'id',
      'isRequired',
      'position',
      'text',
    ])
  })
})

describe("the codes of an edition's shop", () => {
  it.each([
    'document.in-use',
    'document.too-many',
    'document.too-many-versions',
    'consent.too-many',
    'consent.accepted',
  ])('list %s', (code) => {
    expect(errorCodes).toContain(code)
  })
})
