import { Injectable } from '@nestjs/common'
import { type PublicEdition } from '@opos/contract'
import { editions, editionShops, shopVerificationLinks, tenants } from '@opos/db'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'

/** A link that opens, with the edition it opens and the convention that edition belongs to. */
export interface OpenedVerificationLink {
  expiresAt: Date
  edition: PublicEdition
  convention: { slug: string; name: string; defaultLocale: string; timezone: string }
}

/**
 * The verification links of an edition's shop (docs/specs/0030-shop-verification-link.md): the
 * hash of each token, until when it opens and when it ended. A link is ended in place and never
 * deleted but with its edition. Every query names the tenant itself besides RLS: which link
 * opens a shop is decided by them.
 */
@Injectable()
export class ShopVerificationLinksRepository {
  constructor(private readonly context: TenantContextService) {}

  /** Until when the edition's link opens, if it has one that has not ended and not expired. */
  async current(editionId: string, now: Date): Promise<{ expiresAt: Date } | undefined> {
    const [row] = await this.context
      .tx()
      .select({ expiresAt: shopVerificationLinks.expiresAt })
      .from(shopVerificationLinks)
      .where(
        and(
          eq(shopVerificationLinks.tenantId, this.context.tenant().id),
          eq(shopVerificationLinks.editionId, editionId),
          isNull(shopVerificationLinks.endedAt),
          gt(shopVerificationLinks.expiresAt, now),
        ),
      )
    return row
  }

  /** Ends the edition's link, if it has one that has not ended; one that expired ends too. */
  async end(editionId: string) {
    await this.context
      .tx()
      .update(shopVerificationLinks)
      .set({ endedAt: new Date() })
      .where(
        and(
          eq(shopVerificationLinks.tenantId, this.context.tenant().id),
          eq(shopVerificationLinks.editionId, editionId),
          isNull(shopVerificationLinks.endedAt),
        ),
      )
  }

  /** Issues a link under the hash of its token, ending the one before it (I3). */
  async issue(editionId: string, tokenHash: string, expiresAt: Date) {
    await this.end(editionId)
    await this.context
      .tx()
      .insert(shopVerificationLinks)
      .values({ tenantId: this.context.tenant().id, editionId, tokenHash, expiresAt })
  }

  /**
   * The link of the tenant by the hash of its token, while it has not ended and has not expired
   * and its shop is not open, with its edition, published or not, and its convention; undefined once the edition is gone.
   */
  async opened(
    tenantId: string,
    tokenHash: string,
    now: Date,
  ): Promise<OpenedVerificationLink | undefined> {
    const [row] = await this.context
      .tx()
      .select({
        expiresAt: shopVerificationLinks.expiresAt,
        id: editions.id,
        slug: editions.slug,
        name: editions.name,
        startsAt: editions.startsAt,
        endsAt: editions.endsAt,
        isActive: editions.isActive,
        venueName: editions.venueName,
        venueAddress: editions.venueAddress,
        venueCity: editions.venueCity,
        venueLatitude: editions.venueLatitude,
        venueLongitude: editions.venueLongitude,
        venueNote: editions.venueNote,
        conventionSlug: tenants.slug,
        conventionName: tenants.name,
        conventionLocale: tenants.defaultLocale,
        conventionTimezone: tenants.timezone,
      })
      .from(shopVerificationLinks)
      .innerJoin(
        editions,
        and(
          eq(editions.id, shopVerificationLinks.editionId),
          eq(editions.tenantId, shopVerificationLinks.tenantId),
        ),
      )
      .innerJoin(tenants, eq(tenants.id, shopVerificationLinks.tenantId))
      .leftJoin(
        editionShops,
        and(
          eq(editionShops.editionId, shopVerificationLinks.editionId),
          eq(editionShops.tenantId, shopVerificationLinks.tenantId),
        ),
      )
      .where(
        and(
          eq(shopVerificationLinks.tenantId, tenantId),
          eq(shopVerificationLinks.tokenHash, tokenHash),
          isNull(shopVerificationLinks.endedAt),
          gt(shopVerificationLinks.expiresAt, now),
          // A shop that is open shows itself: a writer that opened it without ending its link,
          // as a release before the link, leaves one that must open nothing.
          isNull(editionShops.openedAt),
        ),
      )
    if (!row) return undefined
    const {
      expiresAt,
      conventionSlug,
      conventionName,
      conventionLocale,
      conventionTimezone,
      startsAt,
      endsAt,
      ...edition
    } = row
    return {
      expiresAt,
      edition: { ...edition, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() },
      convention: {
        slug: conventionSlug,
        name: conventionName,
        defaultLocale: conventionLocale,
        timezone: conventionTimezone,
      },
    }
  }
}
