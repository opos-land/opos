import { type NestExpressApplication } from '@nestjs/platform-express'
import { type PendingInvitation } from '@opos/contract'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { GlobalDbService } from '../src/common/database/global-db.service'
import { ROUTE_RATE_LIMITS } from '../src/common/rate-limit/route-rate-limit'
import { loadEnv } from '../src/config/env'
import {
  InvitationClearing,
  KEPT_AFTER_EXPIRY_MS,
} from '../src/modules/tenants/invitation-clearing.service'
import { invitationKey, signInvitationLink } from '../src/modules/tenants/invitation-token'
import { InvitationsRepository } from '../src/modules/tenants/invitations.repository'
import { MembersRepository } from '../src/modules/tenants/members.repository'
import { createApp } from './app'
import { untilBlocked } from './write-races'
import { createAccount, deleteCreatedAccounts, session, signIn, testEmail } from './auth'
import { signInvitation } from './legacy-invitation'
import { deleteMail, fragmentOf, invitationLinkIn, waitForMail } from './mailpit'
import {
  addEdition,
  addEditionAccess,
  addHead,
  addInvitation,
  addOrg,
  closeTenantDb,
  deleteCreatedTenants,
  deleteEdition,
  member,
  type Member,
  openTransaction,
  restore,
  sleep,
  storedMembership,
  storedRows,
  suspend,
  tenantWithHead,
} from './tenants'

// The invitations a convention keeps until they are accepted, withdrawn or cleared
// (docs/specs/0034-pending-invitations.md).

const DAY = 24 * 3600 * 1000
const key = invitationKey(loadEnv().INVITE_SECRET)
const addresses: string[] = []
let app: NestExpressApplication
let head: Member
let writer: Member
let reader: Member

// A convention of its own for each test: its list is empty and its rate limit unspent.
let t: Awaited<ReturnType<typeof tenantWithHead>>
let edition: string
let headId: string
let writerId: string

beforeAll(async () => {
  app = await createApp()
  await app.listen(0, '127.0.0.1')
  ;[head, writer, reader] = await Promise.all([member(), member(), member()])
})

beforeEach(async () => {
  t = await tenantWithHead(undefined, { head })
  edition = await addEdition(t.id)
  headId = (await storedMembership(t.id, head.id))!.id
  writerId = await addOrg(t.id, writer, { settings: 'write' })
  await addEditionAccess(t.id, writerId, edition, { tickets: 'read' })
  await addOrg(t.id, reader, { settings: 'read' })
})

afterAll(async () => {
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await Promise.all(addresses.map(deleteMail))
  await closeTenantDb()
  await app.close()
})

const newAddress = () => {
  const address = testEmail('pending')
  addresses.push(address)
  return address
}

const none = {
  programAccess: 'none',
  websiteContentAccess: 'none',
  editionPageAccess: 'none',
  ticketsAccess: 'none',
} as const

const call = (
  who: Member,
  method: 'get' | 'post' | 'patch' | 'delete',
  path: string,
  body?: object,
) => {
  const agent = request(app.getHttpServer())
  const req = agent[method](path).use(session(who.token)).set('X-Tenant-Slug', t.slug)
  return body ? req.send(body) : req
}
const invite = (who: Member, body: object) => call(who, 'post', '/tenants/current/members', body)
const resend = (who: Member, id: string) =>
  call(who, 'post', `/tenants/current/invitations/${id}/resend`)
const withdraw = (who: Member, id: string) =>
  call(who, 'delete', `/tenants/current/invitations/${id}`)
const listed = async (who: Member = head) =>
  (await call(who, 'get', '/tenants/current/invitations').expect(200)).body as PendingInvitation[]

const preview = (token: string) =>
  request(app.getHttpServer())
    .post('/invitations/preview')
    .set('X-Forwarded-For', `198.51.100.${Math.floor(Math.random() * 250) + 1}`)
    .send({ token })
const accept = (token: string, accessToken: string) =>
  request(app.getHttpServer()).post('/invitations/accept').use(session(accessToken)).send({ token })

/** The tokens of the invitation emails to `address`, once `count` have come, whatever their order. */
async function tokensSentTo(address: string, count = 1) {
  const mails = await waitForMail(address, count)
  return mails.map((mail) => fragmentOf(invitationLinkIn(mail)).get('token')!)
}
const linkOf = (id: string) =>
  signInvitationLink({ id, tenantId: t.id, validUntil: new Date(Date.now() + DAY) }, key)

async function registered(email: string): Promise<Member> {
  const account = await createAccount({}, { email })
  return { ...account, token: await signIn(email) }
}

describe('the list of invitations', () => {
  it('shows what each grants, who sent it and until when it is valid, to whoever reads the team', async () => {
    const [first, second] = [newAddress(), newAddress()]
    const expiresAt = new Date(Date.now() + 30 * DAY).toISOString()
    await invite(head, {
      email: first,
      settingsAccess: 'read',
      expiresAt,
      editions: [{ editionId: edition, ...none, ticketsAccess: 'write' }],
    }).expect(201)
    await invite(writer, { email: second }).expect(201)

    const [newest, oldest, ...rest] = await listed(reader)

    expect(rest).toEqual([])
    expect(newest).toMatchObject({
      email: second,
      role: 'org',
      editions: [],
      expiresAt: null,
      sentBy: { id: writerId, account: { email: writer.email } },
      state: 'pending',
    })
    expect(oldest).toMatchObject({
      email: first,
      settingsAccess: 'read',
      brandingAccess: 'none',
      shopConfigAccess: 'none',
      expiresAt,
      editions: [{ editionId: edition, ...none, ticketsAccess: 'write' }],
      sentBy: { id: headId, account: { email: head.email } },
      state: 'pending',
    })
    const left = new Date(oldest!.validUntil).getTime() - new Date(oldest!.sentAt).getTime()
    expect(Math.abs(left - 7 * DAY)).toBeLessThan(60_000)
  })

  it('is empty in a convention that invited nobody, whatever another holds', async () => {
    await addInvitation(t.id, headId, { email: newAddress() })
    t = await tenantWithHead(undefined, { head })

    expect(await listed()).toEqual([])
  })

  it('tells an invitation that expired, with its days or with the access it grants', async () => {
    const past = new Date(Date.now() - 1000)
    await addInvitation(t.id, headId, { email: newAddress(), validUntil: past })
    const ending = newAddress()
    const expiresAt = new Date(Date.now() + 1500).toISOString()
    const sent = await invite(head, { email: ending, expiresAt }).expect(201)
    // The link works no longer than what it grants.
    expect(sent.body).toMatchObject({ outcome: 'invited', validUntil: expiresAt })
    await sleep(1600)

    expect((await listed()).map((invitation) => invitation.state)).toEqual(['expired', 'expired'])
  })

  it('tells an invitation whose sender may no longer send it', async () => {
    await addInvitation(t.id, writerId, { email: newAddress(), editions: [edition] })
    expect((await listed())[0]!.state).toBe('pending')

    await call(head, 'patch', `/tenants/current/members/${writerId}`, {
      settingsAccess: 'read',
    }).expect(200)

    expect((await listed())[0]!.state).toBe('sender-not-allowed')
  })

  it('loses the invitations of a member removed, and the access to an edition deleted', async () => {
    await addInvitation(t.id, writerId, { email: newAddress() })
    const kept = await addInvitation(t.id, headId, { email: newAddress(), editions: [edition] })

    await call(head, 'delete', `/tenants/current/members/${writerId}`).expect(204)
    await deleteEdition(edition)

    expect(await listed()).toMatchObject([{ id: kept, editions: [], state: 'pending' }])
  })
})

describe('inviting an address invited before', () => {
  it('is refused while its invitation is pending, in any case of letters', async () => {
    const email = newAddress()
    await invite(head, { email }).expect(201)

    const res = await invite(writer, { email: email.toUpperCase() }).expect(409)

    expect(res.body).toMatchObject({ code: 'invitation.pending' })
    expect(await listed()).toHaveLength(1)
  })

  it('replaces an invitation that expired, or whose sender may no longer send it', async () => {
    const [expired, orphaned] = [newAddress(), newAddress()]
    const past = new Date(Date.now() - 1000)
    // Of a head, which an org could not withdraw.
    await addInvitation(t.id, headId, { email: expired, role: 'head', validUntil: past })
    const lapsed = await addOrg(t.id, await member(), { settings: 'write', expired: true })
    await addInvitation(t.id, lapsed, { email: orphaned })

    await invite(writer, { email: expired }).expect(201)
    await invite(writer, { email: orphaned }).expect(201)

    const now = await listed()
    expect(now.map(({ email, role, state }) => ({ email, role, state }))).toEqual([
      { email: orphaned, role: 'org', state: 'pending' },
      { email: expired, role: 'org', state: 'pending' },
    ])
    expect(now.every((invitation) => invitation.sentBy.id === writerId)).toBe(true)
  })

  it('adds an account confirmed since at once, and its invitation goes', async () => {
    const email = newAddress()
    const pending = await addInvitation(t.id, headId, { email })
    const invitee = await registered(email)

    const res = await invite(head, { email }).expect(201)

    expect(res.body).toMatchObject({ outcome: 'added' })
    expect(await listed()).toEqual([])
    expect((await accept(await linkOf(pending), invitee.token).expect(409)).body).toMatchObject({
      code: 'invitation.already-member',
    })
  })
})

describe('withdrawing an invitation', () => {
  it('lets an org withdraw what another sent, and its link stops working', async () => {
    const email = newAddress()
    await invite(head, { email }).expect(201)
    const [token] = await tokensSentTo(email)
    const invitee = await registered(email)
    await preview(token!).expect(200)

    await withdraw(writer, (await listed())[0]!.id).expect(204)

    expect(await listed()).toEqual([])
    expect((await preview(token!).expect(410)).body).toMatchObject({ code: 'invitation.revoked' })
    expect((await accept(token!, invitee.token).expect(410)).body).toMatchObject({
      code: 'invitation.revoked',
    })
    expect(await storedMembership(t.id, invitee.id)).toBeUndefined()
    expect(await storedRows('invitation_editions', t.id)).toEqual([])
  })

  it('leaves the invitation of a head to a head', async () => {
    const id = await addInvitation(t.id, headId, { email: newAddress(), role: 'head' })

    expect((await withdraw(writer, id).expect(403)).body).toMatchObject({
      code: 'member.head-only',
    })
    await withdraw(head, id).expect(204)
  })

  it("answers 404 for another convention's invitation, an unknown one and no identifier", async () => {
    const other = await tenantWithHead()
    const sender = (await storedMembership(other.id, other.head.id))!.id
    const foreign = await addInvitation(other.id, sender, { email: newAddress() })

    for (const id of [foreign, headId, 'not-a-uuid']) {
      await withdraw(head, id).expect(404)
      await resend(head, id).expect(404)
    }
    expect(await storedRows('invitations', other.id)).toHaveLength(1)
  })
})

describe('a sender who leaves the team while the request runs', () => {
  // The invitation is read by one statement and its sender by the next; the cascade of a removal
  // committed between them has taken both.
  const leaving = () => {
    const members = app.get(MembersRepository)
    const find = members.find.bind(members)
    return vi
      .spyOn(members, 'find')
      .mockImplementation((id) => (id === writerId ? Promise.resolve(undefined) : find(id)))
  }

  it('takes their invitation off the list', async () => {
    await addInvitation(t.id, writerId, { email: newAddress() })
    const find = leaving()

    const invitations = await listed().finally(() => find.mockRestore())

    expect(invitations).toEqual([])
  })

  it('leaves their address free for another invitation', async () => {
    const email = newAddress()
    await addInvitation(t.id, writerId, { email })
    const find = leaving()

    const res = await invite(head, { email }).then((answer) => answer)
    find.mockRestore()

    expect(res.status).toBe(201)
    expect(await listed()).toMatchObject([{ email, sentBy: { id: headId } }])
    await waitForMail(email)
  })
})

describe("a head's invitation whose address has an account now", () => {
  it('is not taken away by an org who adds the address with another access', async () => {
    const email = newAddress()
    const id = await addInvitation(t.id, headId, { email, role: 'head' })
    const invitee = await registered(email)

    expect((await invite(writer, { email }).expect(409)).body).toMatchObject({
      code: 'invitation.pending',
    })
    expect((await storedRows('invitations', t.id)).map((row) => row.id)).toEqual([id])
    expect(await storedMembership(t.id, invitee.id)).toBeUndefined()

    // A head could withdraw it, so they add the address at once.
    expect((await invite(head, { email }).expect(201)).body).toMatchObject({ outcome: 'added' })
    expect(await storedRows('invitations', t.id)).toEqual([])
  })

  it('holds no org back once it has expired', async () => {
    const email = newAddress()
    await addInvitation(t.id, headId, {
      email,
      role: 'head',
      validUntil: new Date(Date.now() - 1000),
    })
    await registered(email)

    expect((await invite(writer, { email }).expect(201)).body).toMatchObject({ outcome: 'added' })
    expect(await storedRows('invitations', t.id)).toEqual([])
  })
})

describe('sending an invitation again', () => {
  it('sends a new link with the same access, and ends the old one', async () => {
    const email = newAddress()
    const expiresAt = new Date(Date.now() + 30 * DAY).toISOString()
    await invite(head, {
      email,
      settingsAccess: 'read',
      expiresAt,
      editions: [{ editionId: edition, ...none, ticketsAccess: 'read' }],
    }).expect(201)
    const [old] = await tokensSentTo(email)
    const [before] = await listed()

    const res = await resend(writer, before!.id).expect(200)

    const [after, ...rest] = await listed()
    expect(rest).toEqual([])
    expect(res.body).toEqual(after)
    expect(after).toMatchObject({
      email,
      settingsAccess: 'read',
      expiresAt,
      editions: [{ editionId: edition, ...none, ticketsAccess: 'read' }],
      sentBy: { id: writerId },
    })
    expect(after!.id).not.toBe(before!.id)

    const newest = (await tokensSentTo(email, 2)).find((token) => token !== old)!
    const invitee = await registered(email)
    expect((await accept(old!, invitee.token).expect(410)).body).toMatchObject({
      code: 'invitation.revoked',
    })
    await accept(newest, invitee.token).expect(201)
    const joined = await storedMembership(t.id, invitee.id)
    expect(joined).toMatchObject({
      settingsAccess: 'read',
      editions: [{ editionId: edition, ticketsAccess: 'read' }],
    })
    expect(new Date(joined!.expiresAt!).toISOString()).toBe(expiresAt)
  })

  it('refuses an org whose own access ends before what the invitation grants', async () => {
    const leaving = await member()
    await addOrg(t.id, leaving, { settings: 'write', expiresAt: new Date(Date.now() + DAY) })
    const id = await addInvitation(t.id, headId, { email: newAddress() })
    const before = await storedRows('invitations', t.id)

    expect((await resend(leaving, id).expect(403)).body).toMatchObject({
      code: 'member.expiry-after-own',
    })
    expect(await storedRows('invitations', t.id)).toEqual(before)
  })

  it('takes an invitation over from a sender who may no longer send it, and revives an expired one', async () => {
    const lapsed = await addOrg(t.id, await member(), { settings: 'write', expired: true })
    const orphaned = await addInvitation(t.id, lapsed, { email: newAddress() })
    const expired = await addInvitation(t.id, headId, {
      email: newAddress(),
      validUntil: new Date(Date.now() - 1000),
    })

    await resend(writer, orphaned).expect(200)
    await resend(writer, expired).expect(200)

    expect((await listed()).map((invitation) => invitation.state)).toEqual(['pending', 'pending'])
  })

  it('refuses an org who holds less than the invitation grants, and changes nothing', async () => {
    const ofHead = await addInvitation(t.id, headId, { email: newAddress(), role: 'head' })
    const beyond = await addEdition(t.id)
    const above = await addInvitation(t.id, headId, { email: newAddress(), editions: [beyond] })
    const before = await storedRows('invitations', t.id)

    for (const id of [ofHead, above]) {
      expect((await resend(writer, id).expect(403)).body).toMatchObject({
        code: 'member.above-own',
      })
    }
    expect(await storedRows('invitations', t.id)).toEqual(before)
  })

  it('answers 410 once the access the invitation grants has ended', async () => {
    const past = new Date(Date.now() - 1000)
    const id = await addInvitation(t.id, headId, {
      email: newAddress(),
      expiresAt: past,
      validUntil: past,
    })

    expect((await resend(head, id).expect(410)).body).toMatchObject({ code: 'invitation.expired' })
    expect(await listed()).toHaveLength(1)
  })

  it('answers 410 when that access ends while it waits, and keeps the invitation', async () => {
    const soon = new Date(Date.now() + 2000)
    const id = await addInvitation(t.id, headId, {
      email: newAddress(),
      expiresAt: soon,
      validUntil: soon,
    })
    // A removal of the row that is given up in the end.
    const removal = await openTransaction()
    await removal.sql`delete from invitations where id = ${id}`

    const pending = resend(head, id).then((res) => res)
    let waited: boolean
    let intime: boolean
    try {
      waited = await untilBlocked(removal.sql, pending, 'row', soon.getTime() - Date.now())
      intime = Date.now() < soon.getTime()
      await sleep(soon.getTime() - Date.now() + 200)
    } finally {
      await removal.rollback()
    }

    const res = await pending
    expect(waited && intime, 'the resend waits for the removal before the access ends').toBe(true)
    expect(res.status).toBe(410)
    expect(res.body).toMatchObject({ code: 'invitation.expired' })
    expect((await storedRows('invitations', t.id)).map((row) => row.id)).toEqual([id])
  })

  it('counts to the invitations an hour of the convention', async () => {
    const id = await addInvitation(t.id, headId, { email: newAddress() })
    // Each one is refused after it counts, so no email goes out.
    for (let i = 0; i < ROUTE_RATE_LIMITS.invitations.limit; i++) {
      await invite(head, { email: head.email }).expect(409)
    }

    expect((await resend(head, id).expect(429)).body).toMatchObject({
      code: 'request.rate-limited',
    })
  })
})

describe('accepting an invitation that is kept', () => {
  it('deletes it with its address, and tells its link was used', async () => {
    const email = newAddress()
    const id = await addInvitation(t.id, headId, { email, editions: [edition] })
    const invitee = await registered(email)
    const token = await linkOf(id)

    await accept(token, invitee.token).expect(201)

    expect(await storedRows('invitations', t.id)).toEqual([])
    for (const res of [await preview(token), await accept(token, invitee.token)]) {
      expect(res.status).toBe(409)
      expect(res.body).toMatchObject({ code: 'invitation.used' })
    }
  })

  it('needs the address it was sent to', async () => {
    const id = await addInvitation(t.id, headId, { email: newAddress() })
    const other = await member()

    expect((await accept(await linkOf(id), other.token).expect(403)).body).toMatchObject({
      code: 'invitation.email-mismatch',
    })
    expect(await listed()).toHaveLength(1)
  })

  it('answers 410 past the end the invitation holds, whatever its token says', async () => {
    const email = newAddress()
    const invitee = await registered(email)
    const id = await addInvitation(t.id, headId, {
      email,
      validUntil: new Date(Date.now() - 1000),
    })
    const token = await linkOf(id)

    for (const res of [await preview(token), await accept(token, invitee.token)]) {
      expect(res.status).toBe(410)
      expect(res.body).toMatchObject({ code: 'invitation.expired' })
    }
  })

  it('refuses once a withdrawal of it commits while the acceptance waits', async () => {
    const email = newAddress()
    const id = await addInvitation(t.id, headId, { email })
    const invitee = await registered(email)
    const withdrawal = await openTransaction()
    await withdrawal.sql`delete from invitations where id = ${id}`

    const pending = accept(await linkOf(id), invitee.token).then((res) => res)
    // Asserted after the commit, so a failure leaves no transaction open.
    let waited: boolean
    try {
      waited = await untilBlocked(withdrawal.sql, pending, 'row')
    } finally {
      await withdrawal.commit()
    }

    const res = await pending
    expect(waited, 'the acceptance waits for the withdrawal').toBe(true)
    expect(res.body).toMatchObject({ code: 'invitation.revoked' })
    expect(await storedMembership(t.id, invitee.id)).toBeUndefined()
  })

  it.each([
    ['sending again', resend],
    ['withdrawal', withdraw],
  ])('leaves nothing to a %s that waits for it', async (_, write) => {
    const id = await addInvitation(t.id, headId, { email: newAddress() })
    // What an acceptance does to the row, held open.
    const acceptance = await openTransaction()
    await acceptance.sql`delete from invitations where id = ${id}`

    const pending = write(head, id).then((res) => res)
    let waited: boolean
    try {
      waited = await untilBlocked(acceptance.sql, pending, 'row')
    } finally {
      await acceptance.commit()
    }

    const res = await pending
    expect(waited, 'the write waits for the acceptance').toBe(true)
    expect(res.status).toBe(404)
    expect(await storedRows('invitations', t.id)).toEqual([])
  })

  it('goes on beside an org who adds its address, now an account, to the team', async () => {
    const email = newAddress()
    const id = await addInvitation(t.id, headId, { email })
    const invitee = await registered(email)
    // An acceptance in its own order: the invitation first, then the membership.
    const acceptance = await openTransaction()
    await acceptance.sql`delete from invitations where id = ${id}`

    const adding = invite(writer, { email }).then((res) => res)
    let waited: boolean
    let joined = 'not tried'
    try {
      waited = await untilBlocked(acceptance.sql, adding, 'row')
      joined = await acceptance.sql`
        insert into tenant_memberships (account_id, tenant_id, role)
        values (${invitee.id}, ${t.id}, 'org')`.then(
        () => 'joined',
        (error: unknown) => String(error),
      )
    } finally {
      await (joined === 'joined' ? acceptance.commit() : acceptance.rollback())
    }

    const res = await adding
    expect(waited, 'the org waits for the acceptance').toBe(true)
    expect(joined).toBe('joined')
    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({ code: 'member.exists' })
  })

  it('answers 410 when the invitation ends while it waits, and keeps it', async () => {
    const email = newAddress()
    const invitee = await registered(email)
    const soon = new Date(Date.now() + 2000)
    const id = await addInvitation(t.id, headId, { email, validUntil: soon })
    const token = await linkOf(id)
    // A removal of the row that is given up in the end.
    const removal = await openTransaction()
    await removal.sql`delete from invitations where id = ${id}`

    const pending = accept(token, invitee.token).then((res) => res)
    let waited: boolean
    let intime: boolean
    try {
      waited = await untilBlocked(removal.sql, pending, 'row', soon.getTime() - Date.now())
      intime = Date.now() < soon.getTime()
      await sleep(soon.getTime() - Date.now() + 200)
    } finally {
      await removal.rollback()
    }

    const res = await pending
    expect(waited && intime, 'the acceptance waits for the removal before the end').toBe(true)
    expect(res.status).toBe(410)
    expect(res.body).toMatchObject({ code: 'invitation.expired' })
    expect((await storedRows('invitations', t.id)).map((row) => row.id)).toEqual([id])
    expect(await storedMembership(t.id, invitee.id)).toBeUndefined()
  })

  const legacyLink = (email: string, invitedBy: string) =>
    signInvitation(
      {
        tenantId: t.id,
        email,
        role: 'org',
        tenantPermissions: {
          settingsAccess: 'read',
          brandingAccess: 'none',
          shopConfigAccess: 'none',
        },
        editionPermissions: [],
        expiresAt: null,
        invitedBy,
      },
      key,
    )

  it('takes a link sent before invitations were kept, and drops the kept one of its address', async () => {
    const email = newAddress()
    const invitee = await registered(email)
    await addInvitation(t.id, headId, { email })
    const { token } = await legacyLink(email, headId)

    await preview(token).expect(200)
    await accept(token, invitee.token).expect(201)

    expect(await storedMembership(t.id, invitee.id)).toMatchObject({ settingsAccess: 'read' })
    expect(await listed()).toEqual([])
    for (const res of [await preview(token), await accept(token, invitee.token)]) {
      expect(res.status).toBe(409)
      expect(res.body).toMatchObject({ code: 'invitation.used' })
    }
  })

  // docs/specs/0034-pending-invitations.md, I5: only a head ends a head's invitation.
  it("refuses an org's link sent before invitations were kept while a head's invitation stands", async () => {
    const email = newAddress()
    const invitee = await registered(email)
    const id = await addInvitation(t.id, headId, { email, role: 'head' })
    const { token } = await legacyLink(email, writerId)

    expect((await accept(token, invitee.token).expect(410)).body).toMatchObject({
      code: 'invitation.revoked',
    })
    expect((await storedRows('invitations', t.id)).map((row) => row.id)).toEqual([id])
    expect(await storedMembership(t.id, invitee.id)).toBeUndefined()
  })

  it("refuses an org's link sent before invitations were kept once a head's invitation comes in", async () => {
    const email = newAddress()
    const invitee = await registered(email)
    const { token } = await legacyLink(email, writerId)
    // A head's invitation committed right after the acceptance read that none stands.
    const repository = app.get(InvitationsRepository)
    const pendingFor = repository.pendingFor.bind(repository)
    let id: string | undefined
    const read = vi.spyOn(repository, 'pendingFor').mockImplementation(async (address) => {
      const found = await pendingFor(address)
      if (address === email && !id) id = await addInvitation(t.id, headId, { email, role: 'head' })
      return found
    })

    const res = await accept(token, invitee.token)
      .then((answer) => answer)
      .finally(() => read.mockRestore())

    expect(res.status).toBe(410)
    expect(res.body).toMatchObject({ code: 'invitation.revoked' })
    expect((await storedRows('invitations', t.id)).map((row) => row.id)).toEqual([id])
    expect(await storedMembership(t.id, invitee.id)).toBeUndefined()
  })

  it("lets a head's link sent before invitations were kept end a head's invitation", async () => {
    const email = newAddress()
    const invitee = await registered(email)
    await addInvitation(t.id, headId, { email, role: 'head' })
    const { token } = await legacyLink(email, headId)

    await accept(token, invitee.token).expect(201)

    expect(await listed()).toEqual([])
    expect(await storedMembership(t.id, invitee.id)).toMatchObject({ role: 'org' })
  })
})

describe('clearing expired invitations', () => {
  it('deletes one 30 days after it expired, and none before', async () => {
    expect(KEPT_AFTER_EXPIRY_MS).toBe(30 * DAY)
    const now = new Date()
    const expiredFor = (ms: number) => ({
      email: newAddress(),
      validUntil: new Date(now.getTime() - ms),
      editions: [edition],
    })
    await addInvitation(t.id, headId, expiredFor(30 * DAY + 1000))
    await addInvitation(t.id, headId, expiredFor(31 * DAY))
    const kept = await addInvitation(t.id, headId, expiredFor(30 * DAY - 60_000))
    const pending = await addInvitation(t.id, headId, { email: newAddress() })

    // A page of one: the run goes on to the next.
    const cleared = await app.get(InvitationClearing).run(now, { tenantId: t.id, limit: 1 })

    expect(cleared).toBe(2)
    expect((await storedRows('invitations', t.id)).map((row) => row.id).sort()).toEqual(
      [kept, pending].sort(),
    )
  })

  const longExpired = () => ({
    email: newAddress(),
    validUntil: new Date(Date.now() - 31 * DAY),
  })

  it('passes a suspended convention by, and clears its own once it is restored', async () => {
    await addInvitation(t.id, headId, longExpired())
    const run = () => app.get(InvitationClearing).run(new Date(), { tenantId: t.id })

    await suspend(t.id)
    const found = await app
      .get(GlobalDbService)
      .invitationsExpired(new Date(Date.now() - 30 * DAY), { tenantId: t.id })
    const meanwhile = await run()
    await restore(t.id)

    expect(found).toEqual([])
    expect(meanwhile).toBe(0)
    expect(await run()).toBe(1)
  })

  it('goes on past the invitations it failed to delete', async () => {
    await addInvitation(t.id, headId, longExpired())
    await addInvitation(t.id, headId, longExpired())
    const clear = vi
      .spyOn(app.get(InvitationsRepository), 'clear')
      .mockRejectedValueOnce(new Error('the transaction failed'))

    const cleared = await app
      .get(InvitationClearing)
      .run(new Date(), { tenantId: t.id, limit: 1 })
      .finally(() => clear.mockRestore())

    expect(cleared).toBe(1)
    expect(await storedRows('invitations', t.id)).toHaveLength(1)
  })
})

it('sends a head invitation from another head after the first is demoted', async () => {
  const other = await member()
  await addHead(t.id, other)
  const otherId = (await storedMembership(t.id, other.id))!.id
  const id = await addInvitation(t.id, otherId, { email: newAddress(), role: 'head' })
  await call(head, 'patch', `/tenants/current/members/${otherId}`, {
    role: 'org',
    settingsAccess: 'write',
  }).expect(200)
  expect((await listed())[0]!.state).toBe('sender-not-allowed')

  await resend(head, id).expect(200)

  expect(await listed()).toMatchObject([{ role: 'head', state: 'pending', sentBy: { id: headId } }])
})
