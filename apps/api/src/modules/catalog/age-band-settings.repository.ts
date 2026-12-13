import { Injectable } from '@nestjs/common'
import { AGE_BANDS, type AgeBand, type AgeBandSetting, type AgeBandSettings } from '@opos/contract'
import { editionAgeBands } from '@opos/db'
import { and, eq } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'

/** What an edition says of a band it set nothing for. */
const NOTHING: AgeBandSetting = { blocked: false, message: null }

/** What an edition that set nothing says of every band. */
export const NO_AGE_BAND_SETTINGS = Object.fromEntries(
  AGE_BANDS.map((band) => [band, NOTHING]),
) as AgeBandSettings

/**
 * What the editions of the tenant in context say of their age bands
 * (docs/specs/0026-age-band-messages-and-blocks.md): a message for each band and whether the shop
 * sells it no ticket. One row a band that has something set; a band cleared of both has none.
 * RLS keeps every query inside the tenant, and the edition is the one the route's path names,
 * whose permission the request was checked against.
 */
@Injectable()
export class AgeBandSettingsRepository {
  constructor(private readonly context: TenantContextService) {}

  /** The setting of every band of the edition, a band with no row being unblocked and silent. */
  async of(editionId: string): Promise<AgeBandSettings> {
    const rows = await this.context
      .tx()
      .select({
        band: editionAgeBands.band,
        blocked: editionAgeBands.blocked,
        message: editionAgeBands.message,
      })
      .from(editionAgeBands)
      .where(eq(editionAgeBands.editionId, editionId))
    const set = new Map(rows.map(({ band, ...setting }) => [band, setting]))
    return Object.fromEntries(
      AGE_BANDS.map((band) => [band, set.get(band) ?? NOTHING]),
    ) as AgeBandSettings
  }

  /** The bands of the edition that are blocked, in the order of the bands. */
  async blocked(editionId: string): Promise<AgeBand[]> {
    const settings = await this.of(editionId)
    return AGE_BANDS.filter((band) => settings[band].blocked)
  }

  /**
   * Sets the bands the change names and leaves the others; a band left with no block and no
   * message loses its row.
   */
  async set(editionId: string, changes: Partial<Record<AgeBand, AgeBandSetting>>) {
    const tx = this.context.tx()
    const tenantId = this.context.tenant().id
    for (const band of AGE_BANDS) {
      const change = changes[band]
      if (!change) continue
      if (!change.blocked && change.message === null) {
        await tx
          .delete(editionAgeBands)
          .where(
            and(
              eq(editionAgeBands.tenantId, tenantId),
              eq(editionAgeBands.editionId, editionId),
              eq(editionAgeBands.band, band),
            ),
          )
        continue
      }
      await tx
        .insert(editionAgeBands)
        .values({ tenantId, editionId, band, blocked: change.blocked, message: change.message })
        .onConflictDoUpdate({
          target: [editionAgeBands.editionId, editionAgeBands.band],
          set: { blocked: change.blocked, message: change.message },
        })
    }
  }
}
