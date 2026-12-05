import { randomUUID } from 'node:crypto'
import { type NestExpressApplication } from '@nestjs/platform-express'
import { type LinkPreview } from '@opos/contract'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fileKey } from '../src/modules/files/owners'
import { sniff } from '../src/modules/files/sniff'
import { createApp } from './app'
import { deleteCreatedAccounts, session } from './auth'
import { objectKeys, upload } from './files'
import { png } from './pictures'
import {
  addEdition,
  addEditionAccess,
  addOrg,
  closeTenantDb,
  deleteCreatedTenants,
  member,
  type Member,
  restore,
  setPublished,
  storedRows,
  suspend,
  tenantWithHead,
} from './tenants'

// The previews of shared links (docs/specs/0024-link-previews.md): the description and the
// picture of the convention's page, an edition's page and its shop, what each shows in place of
// what it has not, and what anyone reads of them. Which permission each route needs is checked in
// route-requirements.test.ts; these cover what the routes do.

type Tenant = Awaited<ReturnType<typeof tenantWithHead>>
type Method = 'get' | 'put' | 'delete'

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

const call = (who: Member, method: Method, path: string, slug: string, body?: object) => {
  const agent = request(app.getHttpServer())
  const req = agent[method](path).use(session(who.token)).set('X-Tenant-Slug', slug)
  return body ? req.send(body) : req
}

/** A GET whose answer is read as bytes. */
const bytes = (req: request.Test) =>
  req.buffer(true).parse((response, done) => {
    const chunks: Buffer[] = []
    response.on('data', (chunk: Buffer) => chunks.push(chunk))
    response.on('end', () => done(null, Buffer.concat(chunks)))
  })

const anyone = () => request(app.getHttpServer())

const picture = (width = 1200, height = 630) => upload(png(width, height), 'image/png', 'card.png')

/** The three pages of a tenant and an edition of it, each by the path of its preview. */
const pages = (editionId: string) => ({
  convention: '/link-preview',
  edition: `/editions/${editionId}/link-preview`,
  shop: `/editions/${editionId}/shop/link-preview`,
})

async function place() {
  const t = await tenantWithHead()
  const edition = await addEdition(t.id, { slug: '2027', name: 'Konwent 2027' })
  return { t, edition, paths: pages(edition) }
}

const read = async (t: Tenant, path: string, who = t.head) =>
  (await call(who, 'get', path, t.slug).expect(200)).body as LinkPreview

const describe_ = async (t: Tenant, path: string, description: string | null) =>
  (await call(t.head, 'put', path, t.slug, { description }).expect(200)).body as LinkPreview

const setImage = async (t: Tenant, path: string, file = picture()) =>
  (await call(t.head, 'put', `${path}/image`, t.slug, { file }).expect(200)).body as LinkPreview

const setLogo = async (t: Tenant) =>
  (
    (
      await call(t.head, 'put', '/branding/logo', t.slug, {
        file: upload(png(400, 200), 'image/png', 'logo.png'),
      }).expect(200)
    ).body as { logo: { fileId: string } }
  ).logo

const none = { description: null, image: null, fallback: { description: null, image: null } }

describe('the preview of a page in the panel', () => {
  it.each(['convention', 'edition', 'shop'] as const)(
    'of the %s is empty until it is set',
    async (page) => {
      const { t, paths } = await place()

      expect(await read(t, paths[page])).toEqual(none)
    },
  )

  it.each(['convention', 'edition', 'shop'] as const)(
    'of the %s takes a description, trimmed, and clears it',
    async (page) => {
      const { t, paths } = await place()

      expect(await describe_(t, paths[page], '  Trzy dni gier  ')).toMatchObject({
        description: 'Trzy dni gier',
      })
      expect(await read(t, paths[page])).toMatchObject({ description: 'Trzy dni gier' })
      expect(await describe_(t, paths[page], null)).toMatchObject({ description: null })
    },
  )

  it.each([
    ['over 200 characters', 'o'.repeat(201)],
    ['of two lines', 'Trzy dni\ngier'],
    ['empty', ''],
  ])('refuses a description %s', async (_, description) => {
    const { t, paths } = await place()

    for (const path of Object.values(paths)) {
      const res = await call(t.head, 'put', path, t.slug, { description })
      expect(res.status, path).toBe(400)
    }
  })

  it("sets the shop's description on an edition whose shop has nothing set, and keeps it closed", async () => {
    const { t, edition, paths } = await place()

    await describe_(t, paths.shop, 'Bilety już są')

    expect(await storedRows('edition_shops', t.id)).toEqual([
      expect.objectContaining({
        edition_id: edition,
        opened_at: null,
        link_preview_description: 'Bilety już są',
      }),
    ])
  })

  it.each(['convention', 'edition', 'shop'] as const)(
    'of the %s takes a picture, a JPEG of 1200 × 630 made with the upload',
    async (page) => {
      const { t, edition, paths } = await place()

      const preview = await setImage(t, paths[page], picture(2400, 1600))

      const fileId = preview.image!.fileId
      expect(preview).toMatchObject({ image: { fileId: expect.any(String) as string } })
      const key =
        page === 'convention'
          ? fileKey('convention', t.id, fileId)
          : fileKey('edition', t.id, fileId)
      expect(await objectKeys(key)).toEqual([`${key}large`, `${key}master`])
      if (page !== 'convention') {
        const files = page === 'shop' ? `/editions/${edition}/shop` : `/editions/${edition}`
        const res = await bytes(
          call(t.head, 'get', `${files}/link-preview-files/${fileId}/large`, t.slug),
        ).expect(200)
        expect(res.headers['content-type']).toBe('image/jpeg')
        expect(sniff(res.body as Buffer)).toEqual({
          type: 'image/jpeg',
          width: 1200,
          height: 630,
        })
      }
    },
  )

  it('replaces a picture, whose file goes, and removes it with 204, its file with it', async () => {
    const { t, edition, paths } = await place()
    const first = (await setImage(t, paths.edition)).image!.fileId

    const second = (await setImage(t, paths.edition)).image!.fileId

    expect(second).not.toBe(first)
    expect(await objectKeys(fileKey('edition', t.id, first))).toEqual([])
    await call(t.head, 'delete', `${paths.edition}/image`, t.slug).expect(204)
    expect(await read(t, paths.edition)).toMatchObject({ image: null })
    expect(await objectKeys(fileKey('edition', t.id, second))).toEqual([])
    expect(await storedRows('edition_link_preview_images', t.id)).toEqual([])
    const gone = await call(t.head, 'delete', `${paths.edition}/image`, t.slug)
    expect(gone.status).toBe(404)
    await call(
      t.head,
      'get',
      `/editions/${edition}/link-preview-files/${second}/large`,
      t.slug,
    ).expect(404)
  })

  it('refuses a picture below 1200 × 630, naming the size, and keeps the one it had', async () => {
    const { t, paths } = await place()
    const kept = (await setImage(t, paths.convention)).image

    for (const [width, height] of [
      [1199, 630],
      [1200, 629],
    ]) {
      const res = await call(t.head, 'put', `${paths.convention}/image`, t.slug, {
        file: picture(width, height),
      })
      expect(res.status).toBe(422)
      expect(res.body).toMatchObject({
        code: 'images.too-small',
        params: { width: 1200, height: 630 },
      })
    }
    expect(await read(t, paths.convention)).toMatchObject({ image: kept })
  })

  it('shows in place of what a page has not the page it falls back to, then the logo', async () => {
    const { t, paths } = await place()
    const logo = await setLogo(t)
    const fromLogo = { fileId: logo.fileId, from: 'logo' }

    expect(await read(t, paths.convention)).toMatchObject({
      fallback: { description: null, image: fromLogo },
    })
    expect(await read(t, paths.shop)).toMatchObject({
      fallback: { description: null, image: fromLogo },
    })

    const convention = (await setImage(t, paths.convention)).image!
    await describe_(t, paths.convention, 'Konwent')
    expect(await read(t, paths.convention)).toMatchObject({
      fallback: { description: null, image: fromLogo },
    })
    // The convention's description is no edition's.
    expect(await read(t, paths.edition)).toMatchObject({
      fallback: { description: null, image: { ...convention, from: 'convention' } },
    })

    const edition = (await setImage(t, paths.edition)).image!
    await describe_(t, paths.edition, 'Edycja')
    expect(await read(t, paths.shop)).toEqual({
      description: null,
      image: null,
      fallback: { description: 'Edycja', image: { ...edition, from: 'edition' } },
    })
    // What a page has of its own never stands in its own place.
    expect(await read(t, paths.edition)).toMatchObject({
      description: 'Edycja',
      image: edition,
      fallback: { description: null, image: { ...convention, from: 'convention' } },
    })
  })

  // docs/specs/0024-link-previews.md, P2.
  it("lets an org with the tickets alone read the edition's page's picture the shop shows", async () => {
    const { t, edition, paths } = await place()
    const picked = (await setImage(t, paths.edition)).image!
    const cashier = await member()
    const orgId = await addOrg(t.id, cashier)
    await addEditionAccess(t.id, orgId, edition, { tickets: 'read' })

    expect(await read(t, paths.shop, cashier)).toMatchObject({
      fallback: { image: { ...picked, from: 'edition' } },
    })
    await bytes(
      call(
        cashier,
        'get',
        `/editions/${edition}/shop/link-preview-files/${picked.fileId}/large`,
        t.slug,
      ),
    ).expect(200)
    await call(
      cashier,
      'get',
      `/editions/${edition}/link-preview-files/${picked.fileId}/large`,
      t.slug,
    ).expect(403)
  })

  it("serves on an edition's route no picture of its shop, nor of another edition", async () => {
    const { t, edition, paths } = await place()
    const other = await addEdition(t.id, { slug: '2028' })
    const shop = (await setImage(t, paths.shop)).image!
    const elsewhere = (await setImage(t, pages(other).edition)).image!

    for (const fileId of [shop.fileId, elsewhere.fileId, randomUUID(), 'not-a-uuid']) {
      await call(
        t.head,
        'get',
        `/editions/${edition}/link-preview-files/${fileId}/large`,
        t.slug,
      ).expect(404)
    }
    await call(
      t.head,
      'get',
      `/editions/${edition}/shop/link-preview-files/${elsewhere.fileId}/large`,
      t.slug,
    ).expect(404)
    await call(
      t.head,
      'get',
      `/editions/${edition}/shop/link-preview-files/${shop.fileId}/master`,
      t.slug,
    ).expect(404)
  })
})

describe('the preview of a page for everyone', () => {
  const filePath = (t: Tenant, fileId: string, variant = 'large') =>
    `/public/tenants/${t.slug}/link-preview-files/${fileId}/${variant}`

  it("answers the convention's description and picture with the convention", async () => {
    const { t, paths } = await place()
    expect((await anyone().get(`/public/tenants/${t.slug}`).expect(200)).body).toMatchObject({
      linkPreview: { description: null, image: null },
    })

    await describe_(t, paths.convention, 'Konwent')
    const image = (await setImage(t, paths.convention)).image

    expect((await anyone().get(`/public/tenants/${t.slug}`).expect(200)).body).toMatchObject({
      linkPreview: { description: 'Konwent', image },
    })
  })

  it("answers the edition's page's and the shop's with a published edition", async () => {
    const { t, edition, paths } = await place()
    await describe_(t, paths.edition, 'Edycja')
    const image = (await setImage(t, paths.shop)).image
    await anyone().get(`/public/tenants/${t.slug}/editions/2027`).expect(404)

    await setPublished(edition, true)

    expect(
      (await anyone().get(`/public/tenants/${t.slug}/editions/2027`).expect(200)).body,
    ).toMatchObject({
      linkPreview: { description: 'Edycja', image: null },
      shopLinkPreview: { description: null, image },
    })
  })

  it('serves a picture as a JPEG anyone may cache for good', async () => {
    const { t, edition, paths } = await place()
    await setPublished(edition, true)
    const ids = [
      (await setImage(t, paths.convention)).image!.fileId,
      (await setImage(t, paths.edition)).image!.fileId,
      (await setImage(t, paths.shop)).image!.fileId,
    ]

    for (const fileId of ids) {
      const res = await bytes(anyone().get(filePath(t, fileId))).expect(200)
      expect(res.headers['content-type']).toBe('image/jpeg')
      expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable')
      expect(sniff(res.body as Buffer)).toEqual({ type: 'image/jpeg', width: 1200, height: 630 })
    }
  })

  it("answers 404 for an unpublished edition's picture, a replaced one and another convention's", async () => {
    const [{ t, edition, paths }, other] = await Promise.all([place(), place()])
    const unpublished = (await setImage(t, paths.edition)).image!.fileId
    const theirs = (await setImage(other.t, other.paths.convention)).image!.fileId
    const unknown = await anyone().get(filePath(t, randomUUID())).expect(404)

    expect((await anyone().get(filePath(t, unpublished)).expect(404)).body).toEqual(unknown.body)
    await setPublished(edition, true)
    await bytes(anyone().get(filePath(t, unpublished))).expect(200)
    await setImage(t, paths.edition)
    await anyone().get(filePath(t, unpublished)).expect(404)
    await anyone().get(filePath(t, theirs)).expect(404)
    await anyone()
      .get(filePath(t, theirs, 'master'))
      .expect(404)
    await anyone().get(filePath(t, 'not-a-uuid')).expect(404)
  })

  it('answers 404 for the picture of a suspended convention', async () => {
    const { t, paths } = await place()
    const fileId = (await setImage(t, paths.convention)).image!.fileId

    await suspend(t.id)
    try {
      await anyone().get(filePath(t, fileId)).expect(404)
    } finally {
      await restore(t.id)
    }
    await bytes(anyone().get(filePath(t, fileId))).expect(200)
  })

  it('serves the logo as a JPEG within 600 × 600 for a link with no picture of its own', async () => {
    const { t } = await place()
    const logo = await setLogo(t)

    const res = await bytes(
      anyone().get(`/public/tenants/${t.slug}/logo-files/${logo.fileId}/preview`),
    ).expect(200)

    expect(res.headers['content-type']).toBe('image/jpeg')
    expect(sniff(res.body as Buffer)).toEqual({ type: 'image/jpeg', width: 400, height: 200 })
  })
})
