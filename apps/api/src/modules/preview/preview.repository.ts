import { Injectable } from '@nestjs/common'
import { editions } from '@opos/db'
import { desc } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'

/**
 * The editions of the tenant in context as anyone will read them once published, with whether
 * they are; RLS keeps every query inside the tenant.
 */
@Injectable()
export class PreviewRepository {
  constructor(private readonly context: TenantContextService) {}

  async editions() {
    const rows = await this.context
      .tx()
      .select({
        id: editions.id,
        slug: editions.slug,
        name: editions.name,
        startsAt: editions.startsAt,
        endsAt: editions.endsAt,
        isActive: editions.isActive,
        isPublished: editions.isPublished,
        venueName: editions.venueName,
        venueAddress: editions.venueAddress,
        venueCity: editions.venueCity,
        venueLatitude: editions.venueLatitude,
        venueLongitude: editions.venueLongitude,
        venueNote: editions.venueNote,
      })
      .from(editions)
      .orderBy(desc(editions.startsAt))
    return rows.map(({ startsAt, endsAt, ...row }) => ({
      ...row,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
    }))
  }
}
