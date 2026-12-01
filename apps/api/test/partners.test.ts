import { type NestExpressApplication } from '@nestjs/platform-express'
import {
  MAX_PARTNER_SECTIONS,
  MAX_PARTNERS,
  type PartnerSection,
  type PublicPartnerSection,
} from '@opos/contract'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fileKey } from '../src/modules/files/owners'
import { createApp } from './app'
import { deleteCreatedAccounts, session } from './auth'
import { objectKeys, upload } from './files'
import { pdf, png } from './pictures'
import {
  addEdition,
  addEditionAccess,
  addOrg,
  addPartners,
  addPartnerWithLogo,
  addPartnerSection,
  closeTenantDb,
  deleteCreatedTenants,
  member,
  type Member,
  setPublished,
  storedFiles,
  suspend,
  tenantWithHead,
} from './tenants'

// An edition's partners (docs/specs/0018-edition-partners.md): sections an org names and orders,
// the partners in them with a size, a link and a description, each with one logo, behind the
// permission of the edition's page, and shown to everyone on a published edition's page. Which
// permission each route needs is checked in route-requirements.test.ts; these cover what the
// routes do.

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'

let app: NestExpressApplication

beforeAll(async () => {
  app = await createApp()
  await app.listen(0, '127.0.0.1')
})

afterAll(async () => {
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await closeTenantDb()
  await app.close()
})

const anyone = () => request(app.getHttpServer())

/** A tenant of its own with one edition and one section of partners. */
async function convention() {
  const t = await tenantWithHead()
  const edition = await addEdition(t.id)
  const as = (method: Method, path: string, body?: object, who: Member = t.head) => {
    const agent = request(app.getHttpServer())
    const req = agent[method](`/editions/${edition}${path}`)
      .use(session(who.token))
      .set('X-Tenant-Slug', t.slug)
    return body ? req.send(body) : req
  }
  const listed = async () => (await as('get', '/partner-sections').expect(200)).body as Section[]
  const sponsors = (await as('post', '/partner-sections', { name: 'Sponsors' }).expect(201))
    .body as Section
  const partner = async (values: Record<string, unknown> = {}, section = sponsors.id) =>
    (await as('post', '/partners', { sectionId: section, name: 'Partner', ...values }).expect(201))
      .body as Partner
  return { t, edition, as, listed, sponsors, partner }
}

type Section = PartnerSection
type Partner = PartnerSection['partners'][number]

const names = (sections: Section[]) =>
  sections.map((section) => [section.name, section.partners.map((p) => p.name)])
const logo = (width = 800, height = 400, name = 'logo.png') =>
  upload(png(width, height), 'image/png', name)
const KIND = 'partner-logo'

describe('the sections of partners', () => {
  it('are added last, renamed, moved and deleted, the rest closing ranks', async () => {
    const c = await convention()
    const media = (await c.as('post', '/partner-sections', { name: 'Media' }).expect(201))
      .body as Section
    const friends = (await c.as('post', '/partner-sections', { name: 'Friends' }).expect(201))
      .body as Section
    expect(names(await c.listed())).toEqual([
      ['Sponsors', []],
      ['Media', []],
      ['Friends', []],
    ])

    await c
      .as('patch', `/partner-sections/${friends.id}`, { name: 'Friends of ours', position: 1 })
      .expect(200)
    expect(names(await c.listed()).map(([name]) => name)).toEqual([
      'Friends of ours',
      'Sponsors',
      'Media',
    ])

    await c.as('delete', `/partner-sections/${c.sponsors.id}`).expect(204)
    await c.as('patch', `/partner-sections/${media.id}`, { position: 9 }).expect(200)
    expect(names(await c.listed()).map(([name]) => name)).toEqual(['Friends of ours', 'Media'])
    await c.as('delete', `/partner-sections/${c.sponsors.id}`).expect(404)
  })

  it.each([
    ['a blank name', { name: '  ' }],
    ['a name over 80 characters', { name: 's'.repeat(81) }],
    ['a field it does not have', { name: 'Sponsors', hidden: true }],
  ])('refuses %s', async (_, body) => {
    const c = await convention()

    await c.as('post', '/partner-sections', body).expect(400)
  })

  it('stop at the limit of an edition', async () => {
    const c = await convention()
    for (let at = 1; at < MAX_PARTNER_SECTIONS; at++) await addPartnerSection(c.t.id, c.edition)

    const res = await c.as('post', '/partner-sections', { name: 'One more' })

    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({
      code: 'partner-section.limit-reached',
      params: { limit: MAX_PARTNER_SECTIONS },
    })
  })

  it('take their partners and the logos of them with them', async () => {
    const c = await convention()
    const kept = await c.partner()
    const fileId = (
      (await c.as('put', `/partners/${kept.id}/logo`, { file: logo() }).expect(200)).body as Partner
    ).logo!.fileId

    await c.as('delete', `/partner-sections/${c.sponsors.id}`).expect(204)

    expect(await c.listed()).toEqual([])
    expect(await storedFiles(c.t.id, KIND)).toEqual([])
    expect(await objectKeys(fileKey('edition', c.t.id, fileId))).toEqual([])
  })
})

describe('the partners', () => {
  it('are added last in their section, medium unless sized, with no link and no description', async () => {
    const c = await convention()

    const first = await c.partner({ name: 'Dragon Press' })
    const second = await c.partner({
      name: 'Tavern',
      size: 'large',
      url: 'https://tavern.example',
      description: '  Board games and coffee.  ',
    })

    expect(first).toEqual({
      id: first.id,
      sectionId: c.sponsors.id,
      name: 'Dragon Press',
      size: 'medium',
      url: null,
      description: null,
      position: 1,
      hidden: false,
      logo: null,
    })
    expect(second).toMatchObject({
      size: 'large',
      url: 'https://tavern.example',
      description: 'Board games and coffee.',
    })
  })

  it('are listed largest first, and in their places within a size', async () => {
    const c = await convention()
    await c.partner({ name: 'Medium one' })
    await c.partner({ name: 'Small one', size: 'small' })
    await c.partner({ name: 'Large one', size: 'large' })
    await c.partner({ name: 'Medium two' })

    expect(names(await c.listed())).toEqual([
      ['Sponsors', ['Large one', 'Medium one', 'Medium two', 'Small one']],
    ])
  })

  it('move to a place of their section, and stand last in another section', async () => {
    const c = await convention()
    const media = (await c.as('post', '/partner-sections', { name: 'Media' }).expect(201))
      .body as Section
    const [a, b, d] = [
      await c.partner({ name: 'A' }),
      await c.partner({ name: 'B' }),
      await c.partner({ name: 'D' }),
    ]
    await c.partner({ name: 'Radio' }, media.id)

    await c.as('patch', `/partners/${d.id}`, { position: 1 }).expect(200)
    expect(names(await c.listed())[0]).toEqual(['Sponsors', ['D', 'A', 'B']])

    const movedAway = (
      await c.as('patch', `/partners/${a.id}`, { sectionId: media.id, position: 1 }).expect(200)
    ).body as Partner
    expect(movedAway.sectionId).toBe(media.id)
    expect(names(await c.listed())).toEqual([
      ['Sponsors', ['D', 'B']],
      ['Media', ['A', 'Radio']],
    ])

    await c.as('patch', `/partners/${b.id}`, { sectionId: media.id }).expect(200)
    expect(names(await c.listed())).toEqual([
      ['Sponsors', ['D']],
      ['Media', ['A', 'Radio', 'B']],
    ])
  })

  it('keep their identifier, their fields and their logo in another section', async () => {
    const c = await convention()
    const media = (await c.as('post', '/partner-sections', { name: 'Media' }).expect(201))
      .body as Section
    const p = await c.partner({ size: 'large', url: 'https://p.example', description: 'Hi.' })
    await c.as('patch', `/partners/${p.id}`, { hidden: true }).expect(200)
    const kept = (
      (await c.as('put', `/partners/${p.id}/logo`, { file: logo() }).expect(200)).body as Partner
    ).logo

    const moved = (await c.as('patch', `/partners/${p.id}`, { sectionId: media.id }).expect(200))
      .body as Partner

    expect(moved).toEqual({ ...p, sectionId: media.id, hidden: true, logo: kept })
    expect(await storedFiles(c.t.id, KIND)).toMatchObject([{ id: kept!.fileId }])
  })

  it('are changed, hidden and shown again, and lose a link and a description to null', async () => {
    const c = await convention()
    const p = await c.partner({ url: 'http://partner.example', description: 'Old.' })

    const changed = (
      await c
        .as('patch', `/partners/${p.id}`, {
          name: 'Renamed',
          size: 'small',
          url: null,
          description: null,
          hidden: true,
        })
        .expect(200)
    ).body as Partner

    expect(changed).toMatchObject({
      name: 'Renamed',
      size: 'small',
      url: null,
      description: null,
      hidden: true,
    })
    const shown = (await c.as('patch', `/partners/${p.id}`, { hidden: false }).expect(200))
      .body as Partner
    expect(shown.hidden).toBe(false)
  })

  it.each([
    ['a link that is no web address', { url: 'javascript:alert(1)' }],
    ['a link of another scheme', { url: 'ftp://partner.example' }],
    ['a link over 2000 characters', { url: `https://${'u'.repeat(1993)}` }],
    ['a description over 300 characters', { description: 'd'.repeat(301) }],
    ['a name over 120 characters', { name: 'n'.repeat(121) }],
    ['a size of no box', { size: 'huge' }],
  ])('refuses %s', async (_, values) => {
    const c = await convention()

    await c.as('post', '/partners', { sectionId: c.sponsors.id, name: 'P', ...values }).expect(400)
  })

  it('stop at the limit of an edition', async () => {
    const c = await convention()
    await addPartners(c.t.id, c.edition, c.sponsors.id, MAX_PARTNERS)

    const res = await c.as('post', '/partners', { sectionId: c.sponsors.id, name: 'One more' })

    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({
      code: 'partner.limit-reached',
      params: { limit: MAX_PARTNERS },
    })
  })

  it('stand in a section of the edition the path names alone', async () => {
    const c = await convention()
    const other = await convention()
    const sibling = await addEdition(c.t.id)
    const elsewhere = await addPartnerSection(c.t.id, sibling)
    const p = await c.partner()

    for (const section of [other.sponsors.id, elsewhere, 'no-identifier']) {
      await c.as('post', '/partners', { sectionId: section, name: 'P' }).expect(404)
      await c.as('patch', `/partners/${p.id}`, { sectionId: section }).expect(404)
    }
    for (const id of [(await other.partner()).id, 'no-identifier']) {
      await c.as('patch', `/partners/${id}`, { name: 'Taken' }).expect(404)
      await c.as('delete', `/partners/${id}`).expect(404)
    }
    // Nor a section or a partner of another edition of the convention, or of another convention.
    const sibling2 = await addPartnerWithLogo(c.t.id, sibling)
    for (const id of [other.sponsors.id, sibling2.sectionId]) {
      await c.as('patch', `/partner-sections/${id}`, { name: 'Taken' }).expect(404)
      await c.as('delete', `/partner-sections/${id}`).expect(404)
    }
    for (const at of [`/partners/${sibling2.partnerId}`, `/partners/${sibling2.partnerId}/logo`]) {
      await c.as('delete', at).expect(404)
    }
    await c.as('put', `/partners/${sibling2.partnerId}/logo`, { file: logo() }).expect(404)
    await c.as('get', `/partner-files/${sibling2.fileId}/small`).expect(404)
    const foreign = await addPartnerWithLogo(other.t.id, other.edition)
    await c.as('get', `/partner-files/${foreign.fileId}/small`).expect(404)
    expect(names(await other.listed())[0]).toEqual(['Sponsors', ['Partner']])
  })
})

describe('the logo of a partner', () => {
  it('is put, listed with its partner, replaced and taken away, its file with it', async () => {
    const c = await convention()
    const p = await c.partner()
    const at = `/partners/${p.id}/logo`

    const first = ((await c.as('put', at, { file: logo(500, 250) }).expect(200)).body as Partner)
      .logo
    expect(first).toEqual({ fileId: expect.any(String) as string, width: 500, height: 250 })
    // The small size is made with the upload, the others by their first read.
    const key = fileKey('edition', c.t.id, first!.fileId)
    expect(await objectKeys(key)).toEqual([`${key}master`, `${key}small`])
    expect((await c.listed())[0]!.partners[0]!.logo).toEqual(first)

    const second = ((await c.as('put', at, { file: logo(600, 300) }).expect(200)).body as Partner)
      .logo
    expect(second!.fileId).not.toBe(first!.fileId)
    expect(await storedFiles(c.t.id, KIND)).toMatchObject([
      { id: second!.fileId, editionId: c.edition },
    ])
    expect(await objectKeys(key)).toEqual([])

    await c.as('delete', at).expect(204)
    expect((await c.listed())[0]!.partners[0]!.logo).toBeNull()
    expect(await storedFiles(c.t.id, KIND)).toEqual([])
    await c.as('delete', at).expect(404)
  })

  it('goes with its partner, its file with it', async () => {
    const c = await convention()
    const p = await c.partner()
    await c.as('put', `/partners/${p.id}/logo`, { file: logo() }).expect(200)

    await c.as('delete', `/partners/${p.id}`).expect(204)

    expect(await storedFiles(c.t.id, KIND)).toEqual([])
  })

  it('is an image alone, and keeps no file it refuses', async () => {
    const c = await convention()
    const p = await c.partner()

    const res = await c.as('put', `/partners/${p.id}/logo`, {
      file: upload(pdf(), 'application/pdf', 'logo.pdf'),
    })

    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.status).toBeLessThan(500)
    expect(await storedFiles(c.t.id, KIND)).toEqual([])
  })

  it("is served in every size to the edition's orgs, of a hidden partner too", async () => {
    const c = await convention()
    const p = await c.partner()
    const fileId = (
      (await c.as('put', `/partners/${p.id}/logo`, { file: logo(1200, 600) }).expect(200))
        .body as Partner
    ).logo!.fileId
    await c.as('patch', `/partners/${p.id}`, { hidden: true }).expect(200)
    const [reader, stranger] = [await member(), await member()]
    await addEditionAccess(c.t.id, await addOrg(c.t.id, reader), c.edition, { editionPage: 'read' })
    await addEditionAccess(c.t.id, await addOrg(c.t.id, stranger), c.edition, {
      program: 'write',
      tickets: 'write',
    })

    for (const variant of ['small', 'medium', 'large']) {
      const res = await c.as('get', `/partner-files/${fileId}/${variant}`, undefined, reader)

      expect(res.status).toBe(200)
      expect(res.headers['content-type']).toBe('image/webp')
      expect(res.headers['cache-control']).toMatch(/no-store/)
    }
    await c.as('get', `/partner-files/${fileId}/master`).expect(404)
    await c.as('get', '/partner-files/no-uuid/small').expect(404)
    await c.as('get', `/partner-files/${fileId}/small`, undefined, stranger).expect(403)
    // And it is no file of an add-on.
    await c.as('get', `/add-on-files/${fileId}/small`).expect(404)
  })
})

describe("an edition's partners as everyone reads them", () => {
  const publicly = (slug: string, editionSlug: string) =>
    anyone().get(`/public/tenants/${slug}/editions/${editionSlug}/partners`)
  const logoFile = (slug: string, fileId: string, variant = 'small') =>
    anyone().get(`/public/tenants/${slug}/partner-files/${fileId}/${variant}`)

  /** A published edition with two sections, one of them holding a hidden partner alone. */
  async function published() {
    const c = await convention()
    const media = (await c.as('post', '/partner-sections', { name: 'Media' }).expect(201))
      .body as Section
    const hidden = await c.partner({ name: 'Hidden' }, media.id)
    await c.as('patch', `/partners/${hidden.id}`, { hidden: true }).expect(200)
    const small = await c.partner({ name: 'Small', size: 'small' })
    const large = await c.partner({
      name: 'Large',
      size: 'large',
      url: 'https://large.example',
      description: 'Thanks.',
    })
    const fileId = (
      (await c.as('put', `/partners/${large.id}/logo`, { file: logo() }).expect(200))
        .body as Partner
    ).logo!.fileId
    const hiddenFile = (
      (await c.as('put', `/partners/${hidden.id}/logo`, { file: logo() }).expect(200))
        .body as Partner
    ).logo!.fileId
    const { slug } = (await c.as('get', '').expect(200)).body as { slug: string }
    return { ...c, slug, small, large, fileId, hiddenFile }
  }

  it('lists the sections that show a partner, each partner by what the page shows', async () => {
    const c = await published()
    await publicly(c.t.slug, c.slug).expect(404)
    await setPublished(c.edition, true)

    const sections = (await publicly(c.t.slug, c.slug).expect(200)).body as PublicPartnerSection[]

    expect(sections).toEqual([
      {
        name: 'Sponsors',
        partners: [
          {
            id: c.large.id,
            name: 'Large',
            size: 'large',
            url: 'https://large.example',
            description: 'Thanks.',
            logo: { fileId: c.fileId, width: 800, height: 400 },
          },
          {
            id: c.small.id,
            name: 'Small',
            size: 'small',
            url: null,
            description: null,
            logo: null,
          },
        ],
      },
    ])
  })

  it("serves a shown partner's logo, and nothing of a hidden one or another convention", async () => {
    const c = await published()
    const other = await published()
    await logoFile(c.t.slug, c.fileId).expect(404)
    await setPublished(c.edition, true)
    await setPublished(other.edition, true)

    for (const variant of ['small', 'medium', 'large']) {
      const res = await logoFile(c.t.slug, c.fileId, variant).expect(200)
      expect(res.headers['content-type']).toBe('image/webp')
    }
    await logoFile(c.t.slug, c.hiddenFile).expect(404)
    await logoFile(other.t.slug, c.fileId).expect(404)
    await logoFile(c.t.slug, c.fileId, 'master').expect(404)
    await logoFile(c.t.slug, 'no-uuid').expect(404)
    await anyone().get(`/public/tenants/${c.t.slug}/add-on-files/${c.fileId}/small`).expect(404)

    await suspend(c.t.id)
    await logoFile(c.t.slug, c.fileId).expect(404)
    await publicly(c.t.slug, c.slug).expect(404)
  })
})
