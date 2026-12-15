import { Injectable } from '@nestjs/common'
import {
  type CreatePartner,
  MAX_PARTNER_SECTIONS,
  MAX_PARTNERS,
  type Partner,
  type PartnerSection,
  type PublicPartnerSection,
  type UpdatePartner,
} from '@opos/contract'
import { editions, partnerLogos, partners, partnerSections, uploadedFiles } from '@opos/db'
import { and, asc, eq, isNull, sql } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { ApiError, notFound } from '../../common/errors/api-error'
import { moved } from '../../common/order'
import { isUuid } from '../../common/uuid'
import { arrange, hiddenAt, orderOf } from '../catalog/places'

const columns = {
  id: partners.id,
  sectionId: partners.sectionId,
  name: partners.name,
  size: partners.size,
  url: partners.url,
  description: partners.description,
  position: partners.position,
  hiddenAt: partners.hiddenAt,
  logoFileId: partnerLogos.fileId,
  logoWidth: uploadedFiles.width,
  logoHeight: uploadedFiles.height,
}

type Row = Omit<Partner, 'hidden' | 'logo'> & {
  hiddenAt: Date | null
  logoFileId: string | null
  logoWidth: number | null
  logoHeight: number | null
}

const toPartner = ({
  hiddenAt: hidden,
  logoFileId,
  logoWidth,
  logoHeight,
  ...row
}: Row): Partner => ({
  ...row,
  hidden: hidden !== null,
  // An image always has its width and height: they are read from the picture as it is kept.
  logo:
    logoFileId && logoWidth && logoHeight
      ? { fileId: logoFileId, width: logoWidth, height: logoHeight }
      : null,
})

/** A list of the edition holds the most it may: nothing is added to it. */
const limitReached = (
  code: 'partner-section.limit-reached' | 'partner.limit-reached',
  limit: number,
) => new ApiError(409, code, 'The edition holds the most it may', { limit })

/**
 * The sections of partners and the partners of the editions of the tenant in context
 * (docs/specs/0018-edition-partners.md); RLS keeps every query inside the tenant, and every row
 * is looked up within the edition of the path, whose permission the request was checked against.
 * A write runs under the tenant's write lock, so nothing changes the counts and the places it
 * reads before it writes.
 */
@Injectable()
export class PartnersRepository {
  constructor(private readonly context: TenantContextService) {}

  /** The partners, each with its logo, largest first and in their places within a size (N2). */
  private listed() {
    return this.context
      .tx()
      .select(columns)
      .from(partners)
      .leftJoin(partnerLogos, eq(partnerLogos.partnerId, partners.id))
      .leftJoin(uploadedFiles, eq(uploadedFiles.id, partnerLogos.fileId))
  }

  private readonly shownOrder = [asc(partners.size), asc(partners.position), asc(partners.id)]

  /** The sections of the edition in their order, each with its partners, hidden ones too. */
  async sections(editionId: string): Promise<PartnerSection[]> {
    const sections = await this.context
      .tx()
      .select({ id: partnerSections.id, name: partnerSections.name })
      .from(partnerSections)
      .where(eq(partnerSections.editionId, editionId))
      .orderBy(asc(partnerSections.position), asc(partnerSections.id))
    const rows = await this.listed()
      .where(eq(partners.editionId, editionId))
      .orderBy(...this.shownOrder)
    return sections.map((section) => ({
      ...section,
      partners: rows.filter((row) => row.sectionId === section.id).map(toPartner),
    }))
  }

  /** The section of the edition, or 404; one of another edition or tenant is no section here. */
  async section(editionId: string, id: string): Promise<PartnerSection> {
    const found = isUuid(id)
      ? (await this.sections(editionId)).find((section) => section.id === id)
      : undefined
    if (!found) throw notFound('partner section')
    return found
  }

  /** A new section takes the last place of the edition's. */
  async createSection(editionId: string, name: string): Promise<PartnerSection> {
    const held = await orderOf(this.context.tx(), partnerSections, editionId)
    if (held.length >= MAX_PARTNER_SECTIONS) {
      throw limitReached('partner-section.limit-reached', MAX_PARTNER_SECTIONS)
    }
    const [row] = await this.context
      .tx()
      .insert(partnerSections)
      .values({ tenantId: this.context.tenant().id, editionId, name, position: held.length + 1 })
      .returning({ id: partnerSections.id })
    return this.section(editionId, row!.id)
  }

  async updateSection(
    editionId: string,
    id: string,
    changes: { name?: string; position?: number },
  ): Promise<PartnerSection> {
    await this.section(editionId, id)
    const tx = this.context.tx()
    if (changes.name !== undefined) {
      await tx
        .update(partnerSections)
        .set({ name: changes.name })
        .where(and(eq(partnerSections.editionId, editionId), eq(partnerSections.id, id)))
    }
    if (changes.position !== undefined) {
      const order = await orderOf(tx, partnerSections, editionId)
      await arrange(tx, partnerSections, editionId, moved(order, id, changes.position))
    }
    return this.section(editionId, id)
  }

  /**
   * Deletes the section and, by its key, its partners and their logos; answers the files of the
   * logos that went, for the caller to release. The other sections close ranks.
   */
  async removeSection(editionId: string, id: string): Promise<string[]> {
    const section = await this.section(editionId, id)
    const tx = this.context.tx()
    await tx
      .delete(partnerSections)
      .where(and(eq(partnerSections.editionId, editionId), eq(partnerSections.id, section.id)))
    await arrange(tx, partnerSections, editionId, await orderOf(tx, partnerSections, editionId))
    return section.partners.flatMap((partner) => (partner.logo ? [partner.logo.fileId] : []))
  }

  /** The partners of a section, by identifier, in their places. */
  private async sectionOrder(sectionId: string): Promise<string[]> {
    const rows = await this.context
      .tx()
      .select({ id: partners.id })
      .from(partners)
      .where(eq(partners.sectionId, sectionId))
      .orderBy(asc(partners.position), asc(partners.id))
    return rows.map((row) => row.id)
  }

  /** The partner, or 404; one of another edition or tenant is no partner of this path. */
  async get(editionId: string, id: string): Promise<Partner> {
    if (!isUuid(id)) throw notFound('partner')
    const [row] = await this.listed().where(
      and(eq(partners.editionId, editionId), eq(partners.id, id)),
    )
    if (!row) throw notFound('partner')
    return toPartner(row)
  }

  /** A new partner takes the last place of its section. */
  async create(editionId: string, values: CreatePartner): Promise<Partner> {
    const section = await this.section(editionId, values.sectionId)
    const [count] = await this.context
      .tx()
      .select({ held: sql<number>`count(*)::int` })
      .from(partners)
      .where(eq(partners.editionId, editionId))
    if (count!.held >= MAX_PARTNERS) throw limitReached('partner.limit-reached', MAX_PARTNERS)
    const [row] = await this.context
      .tx()
      .insert(partners)
      .values({
        tenantId: this.context.tenant().id,
        editionId,
        sectionId: section.id,
        name: values.name,
        size: values.size ?? 'medium',
        url: values.url ?? null,
        description: values.description ?? null,
        position: section.partners.length + 1,
      })
      .returning({ id: partners.id })
    return this.get(editionId, row!.id)
  }

  /**
   * Changes the partner. Another section takes it last, or at the place the change names, and
   * the one it left closes ranks (P4). A partner hidden again keeps the moment it was first
   * hidden at.
   */
  async update(editionId: string, id: string, changes: UpdatePartner): Promise<Partner> {
    const stored = await this.get(editionId, id)
    const { sectionId, position, hidden, ...fields } = changes
    const tx = this.context.tx()
    const target =
      sectionId === undefined || sectionId === stored.sectionId
        ? stored.sectionId
        : (await this.section(editionId, sectionId)).id
    const movesAway = target !== stored.sectionId
    if (Object.keys(fields).length > 0 || hidden !== undefined) {
      await tx
        .update(partners)
        .set({
          ...fields,
          ...(hidden !== undefined && { hiddenAt: hiddenAt(partners.hiddenAt, hidden) }),
        })
        .where(and(eq(partners.editionId, editionId), eq(partners.id, id)))
    }
    if (movesAway) {
      await this.moveToSection(editionId, id, target)
      await arrange(tx, partners, editionId, await this.sectionOrder(stored.sectionId))
    }
    if (movesAway || position !== undefined) {
      const order = await this.sectionOrder(target)
      await arrange(
        tx,
        partners,
        editionId,
        position === undefined ? order : moved(order, id, position),
      )
    }
    return this.get(editionId, id)
  }

  /**
   * Puts the partner last in another section of its edition. Its section is a pointer no role
   * updates (docs/ARCHITECTURE.md, Tenant isolation): the partner is deleted and added again, with
   * its identifier, what it says and its logo, whose file stays as it is.
   */
  private async moveToSection(editionId: string, id: string, sectionId: string) {
    const tx = this.context.tx()
    const inEdition = and(eq(partners.editionId, editionId), eq(partners.id, id))
    const [row] = await tx.select().from(partners).where(inEdition)
    const [logo] = await tx
      .select({ fileId: partnerLogos.fileId })
      .from(partnerLogos)
      .where(and(eq(partnerLogos.editionId, editionId), eq(partnerLogos.partnerId, id)))
    await tx.delete(partners).where(inEdition)
    await tx.insert(partners).values({ ...row!, sectionId, position: MAX_PARTNERS + 1 })
    if (logo) await this.setLogo(editionId, id, logo.fileId)
  }

  /** Deletes the partner and its logo with it; its section closes ranks. */
  async remove(editionId: string, partner: Partner) {
    const tx = this.context.tx()
    await tx
      .delete(partners)
      .where(and(eq(partners.editionId, editionId), eq(partners.id, partner.id)))
    await arrange(tx, partners, editionId, await this.sectionOrder(partner.sectionId))
  }

  /** Takes away the logo of the partner of the edition; answers its file, or none. */
  async clearLogo(editionId: string, id: string): Promise<string | undefined> {
    const [gone] = await this.context
      .tx()
      .delete(partnerLogos)
      .where(and(eq(partnerLogos.editionId, editionId), eq(partnerLogos.partnerId, id)))
      .returning({ fileId: partnerLogos.fileId })
    return gone?.fileId
  }

  /** A file just kept as the logo of a partner that has none. */
  async setLogo(editionId: string, id: string, fileId: string) {
    await this.context
      .tx()
      .insert(partnerLogos)
      .values({ tenantId: this.context.tenant().id, editionId, partnerId: id, fileId })
  }

  /**
   * The file of the logo of one of the edition's partners, hidden ones too. Anything else is no
   * file of this route. The identifier is the one the row holds: a uuid reads the same in either
   * case, and the bucket's keys do not.
   */
  async logoFile(editionId: string, fileId: string): Promise<string | undefined> {
    const [logo] = await this.context
      .tx()
      .select({ fileId: partnerLogos.fileId })
      .from(partnerLogos)
      .where(and(eq(partnerLogos.editionId, editionId), eq(partnerLogos.fileId, fileId)))
    return logo?.fileId
  }

  /**
   * The sections of a published edition that show a partner, each with the partners it shows,
   * by what its page shows of them (D1-D4).
   */
  async shown(editionId: string): Promise<PublicPartnerSection[]> {
    const sections = await this.sections(editionId)
    return sections.flatMap(({ name, partners: held }) => {
      const shown = held
        .filter((partner) => !partner.hidden)
        .map(({ id, name, size, url, description, logo }) => ({
          id,
          name,
          size,
          url,
          description,
          logo,
        }))
      return shown.length > 0 ? [{ name, partners: shown }] : []
    })
  }

  /**
   * The file of a partner's logo that is for everyone: of a partner that is not hidden, of a
   * published edition. The query names the tenant itself besides RLS, since what it answers
   * decides which file anyone may read. The identifier is the one the row holds, as in
   * `logoFile`. With `within`, the edition of a verification link, it is a logo of that edition
   * alone, published or not (docs/specs/0030-shop-verification-link.md, V7).
   */
  async shownLogoFile(
    tenantId: string,
    fileId: string,
    within?: string,
  ): Promise<{ fileId: string; editionId: string } | undefined> {
    const [logo] = await this.context
      .tx()
      .select({ fileId: partnerLogos.fileId, editionId: partnerLogos.editionId })
      .from(partnerLogos)
      .innerJoin(partners, eq(partners.id, partnerLogos.partnerId))
      .innerJoin(editions, eq(editions.id, partners.editionId))
      .where(
        and(
          eq(partnerLogos.fileId, fileId),
          eq(partners.tenantId, tenantId),
          isNull(partners.hiddenAt),
          within === undefined ? eq(editions.isPublished, true) : eq(editions.id, within),
        ),
      )
    return logo
  }
}
