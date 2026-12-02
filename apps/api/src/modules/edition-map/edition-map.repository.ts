import { Injectable } from '@nestjs/common'
import {
  type CreateSpot,
  type CreateTravelOption,
  MAX_SPOTS,
  MAX_TRAVEL_OPTIONS,
  type PublicGettingThere,
  type Spot,
  type TravelOption,
  type UpdateSpot,
  type UpdateTravelOption,
} from '@opos/contract'
import { editionSpots, editionTravelOptions } from '@opos/db'
import { and, asc, eq } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { ApiError, notFound } from '../../common/errors/api-error'
import { moved } from '../../common/order'
import { isUuid } from '../../common/uuid'
import { arrange, orderOf, type OrderedTable } from '../catalog/places'

const travelOptionColumns = {
  id: editionTravelOptions.id,
  kind: editionTravelOptions.kind,
  name: editionTravelOptions.name,
  lines: editionTravelOptions.lines,
  walkMinutes: editionTravelOptions.walkMinutes,
  description: editionTravelOptions.description,
  latitude: editionTravelOptions.latitude,
  longitude: editionTravelOptions.longitude,
  position: editionTravelOptions.position,
}

const spotColumns = {
  id: editionSpots.id,
  kind: editionSpots.kind,
  name: editionSpots.name,
  description: editionSpots.description,
  openingHours: editionSpots.openingHours,
  latitude: editionSpots.latitude,
  longitude: editionSpots.longitude,
  position: editionSpots.position,
}

type TravelOptionRow = Omit<TravelOption, 'point'> & {
  latitude: number | null
  longitude: number | null
}

const toTravelOption = ({ latitude, longitude, ...row }: TravelOptionRow): TravelOption => ({
  ...row,
  point: latitude === null || longitude === null ? null : { latitude, longitude },
})

const toSpot = ({
  latitude,
  longitude,
  ...row
}: Omit<Spot, 'point'> & { latitude: number; longitude: number }): Spot => ({
  ...row,
  point: { latitude, longitude },
})

/** The columns a travel option's fields write. */
const travelOptionValues = (values: CreateTravelOption) => ({
  kind: values.kind,
  name: values.name,
  lines: values.lines,
  walkMinutes: values.walkMinutes,
  description: values.description,
  latitude: values.point?.latitude ?? null,
  longitude: values.point?.longitude ?? null,
})

/** The columns a spot's fields write. */
const spotValues = (values: CreateSpot) => ({
  kind: values.kind,
  name: values.name,
  description: values.description,
  openingHours: values.openingHours,
  latitude: values.point.latitude,
  longitude: values.point.longitude,
})

/**
 * The travel options and the spots of the editions of the tenant in context
 * (docs/specs/0021-edition-map.md); RLS keeps every query inside the tenant, and every row is
 * looked up within the edition of the path, whose permission the request was checked against. A
 * write runs under the tenant's write lock, so nothing changes the count and the places it reads
 * before it writes.
 */
@Injectable()
export class EditionMapRepository {
  constructor(private readonly context: TenantContextService) {}

  /** The travel options of the edition in their order. */
  async travelOptions(editionId: string): Promise<TravelOption[]> {
    const rows = await this.context
      .tx()
      .select(travelOptionColumns)
      .from(editionTravelOptions)
      .where(eq(editionTravelOptions.editionId, editionId))
      .orderBy(asc(editionTravelOptions.position), asc(editionTravelOptions.id))
    return rows.map(toTravelOption)
  }

  /** The travel option, or 404; one of another edition or tenant is none of this path. */
  async travelOption(editionId: string, id: string): Promise<TravelOption> {
    if (!isUuid(id)) throw notFound('travel option')
    const [row] = await this.context
      .tx()
      .select(travelOptionColumns)
      .from(editionTravelOptions)
      .where(and(eq(editionTravelOptions.editionId, editionId), eq(editionTravelOptions.id, id)))
    if (!row) throw notFound('travel option')
    return toTravelOption(row)
  }

  /** A new travel option takes the last place of the edition's (T4), up to the limit (T5). */
  async createTravelOption(editionId: string, values: CreateTravelOption) {
    const position = await this.nextPlace(
      editionTravelOptions,
      editionId,
      MAX_TRAVEL_OPTIONS,
      'travel-option.limit-reached',
    )
    const [row] = await this.context
      .tx()
      .insert(editionTravelOptions)
      .values({
        tenantId: this.context.tenant().id,
        editionId,
        ...travelOptionValues(values),
        position,
      })
      .returning({ id: editionTravelOptions.id })
    return this.travelOption(editionId, row!.id)
  }

  /** Changes the travel option whole, or moves it to the place the change names. */
  async updateTravelOption(editionId: string, id: string, changes: UpdateTravelOption) {
    await this.travelOption(editionId, id)
    if ('position' in changes) {
      await this.move(editionTravelOptions, editionId, id, changes.position)
    } else {
      await this.context
        .tx()
        .update(editionTravelOptions)
        .set(travelOptionValues(changes))
        .where(and(eq(editionTravelOptions.editionId, editionId), eq(editionTravelOptions.id, id)))
    }
    return this.travelOption(editionId, id)
  }

  /** Deletes the travel option; the others close ranks. */
  async removeTravelOption(editionId: string, id: string) {
    const option = await this.travelOption(editionId, id)
    await this.context
      .tx()
      .delete(editionTravelOptions)
      .where(
        and(eq(editionTravelOptions.editionId, editionId), eq(editionTravelOptions.id, option.id)),
      )
    await this.closeRanks(editionTravelOptions, editionId)
  }

  /** The spots of the edition in their order. */
  async spots(editionId: string): Promise<Spot[]> {
    const rows = await this.context
      .tx()
      .select(spotColumns)
      .from(editionSpots)
      .where(eq(editionSpots.editionId, editionId))
      .orderBy(asc(editionSpots.position), asc(editionSpots.id))
    return rows.map(toSpot)
  }

  /** The spot, or 404; one of another edition or tenant is none of this path. */
  async spot(editionId: string, id: string): Promise<Spot> {
    if (!isUuid(id)) throw notFound('spot')
    const [row] = await this.context
      .tx()
      .select(spotColumns)
      .from(editionSpots)
      .where(and(eq(editionSpots.editionId, editionId), eq(editionSpots.id, id)))
    if (!row) throw notFound('spot')
    return toSpot(row)
  }

  /** A new spot takes the last place of the edition's (S3), up to the limit (S4). */
  async createSpot(editionId: string, values: CreateSpot) {
    const position = await this.nextPlace(editionSpots, editionId, MAX_SPOTS, 'spot.limit-reached')
    const [row] = await this.context
      .tx()
      .insert(editionSpots)
      .values({ tenantId: this.context.tenant().id, editionId, ...spotValues(values), position })
      .returning({ id: editionSpots.id })
    return this.spot(editionId, row!.id)
  }

  /** Changes the spot whole, or moves it to the place the change names. */
  async updateSpot(editionId: string, id: string, changes: UpdateSpot) {
    await this.spot(editionId, id)
    if ('position' in changes) {
      await this.move(editionSpots, editionId, id, changes.position)
    } else {
      await this.context
        .tx()
        .update(editionSpots)
        .set(spotValues(changes))
        .where(and(eq(editionSpots.editionId, editionId), eq(editionSpots.id, id)))
    }
    return this.spot(editionId, id)
  }

  /** Deletes the spot; the others close ranks. */
  async removeSpot(editionId: string, id: string) {
    const spot = await this.spot(editionId, id)
    await this.context
      .tx()
      .delete(editionSpots)
      .where(and(eq(editionSpots.editionId, editionId), eq(editionSpots.id, spot.id)))
    await this.closeRanks(editionSpots, editionId)
  }

  /** The way to a published edition's venue as its page shows it (D1-D2), without the places. */
  async gettingThere(editionId: string): Promise<PublicGettingThere> {
    const [travelOptions, spots] = [
      await this.travelOptions(editionId),
      await this.spots(editionId),
    ]
    return {
      travelOptions: travelOptions.map(({ position: _, ...option }) => option),
      spots: spots.map(({ position: _, ...spot }) => spot),
    }
  }

  /** The place after the last of the edition's rows, or a refusal at the limit. */
  private async nextPlace(
    table: OrderedTable,
    editionId: string,
    limit: number,
    code: 'travel-option.limit-reached' | 'spot.limit-reached',
  ) {
    const held = await orderOf(this.context.tx(), table, editionId)
    if (held.length >= limit) {
      throw new ApiError(409, code, 'The edition holds the most it may', { limit })
    }
    return held.length + 1
  }

  private async move(table: OrderedTable, editionId: string, id: string, place: number) {
    const tx = this.context.tx()
    await arrange(tx, table, editionId, moved(await orderOf(tx, table, editionId), id, place))
  }

  private async closeRanks(table: OrderedTable, editionId: string) {
    const tx = this.context.tx()
    await arrange(tx, table, editionId, await orderOf(tx, table, editionId))
  }
}
