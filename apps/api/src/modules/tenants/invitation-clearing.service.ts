import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { GlobalDbService, type JobScope } from '../../common/database/global-db.service'
import { InvitationsRepository } from './invitations.repository'

const DAY = 24 * 60 * 60 * 1000

/** How long an invitation stays on the team's list after it expired. */
export const KEPT_AFTER_EXPIRY_MS = 30 * DAY

/** How often the job runs, and how long after the start it first does. */
const CLEAR_EVERY_MS = DAY
const FIRST_CLEARING_MS = 10 * 60 * 1000

/** How many invitations one page of a run holds. */
const CLEARING_PAGE = 200

/**
 * Deletes the invitations nobody accepted, 30 days after each expired, and with them the address
 * of a person who may hold no account (docs/specs/0034-pending-invitations.md, I8). Several API
 * processes may run it at once: a second one finds the rows gone.
 */
@Injectable()
export class InvitationClearing implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(InvitationClearing.name)
  private timer?: NodeJS.Timeout

  constructor(
    private readonly global: GlobalDbService,
    private readonly context: TenantContextService,
    private readonly invitations: InvitationsRepository,
  ) {}

  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test') return
    const run = () => {
      this.run()
        .catch((error: unknown) =>
          this.logger.error(`Clearing the invitations failed: ${String(error)}`),
        )
        .finally(() => (this.timer = setTimeout(run, CLEAR_EVERY_MS).unref()))
    }
    this.timer = setTimeout(run, FIRST_CLEARING_MS).unref()
  }

  onApplicationShutdown() {
    clearTimeout(this.timer)
  }

  /**
   * One run, a page at a time, each after the last invitation of the one before, so a tenant whose
   * transaction fails holds no other back. It returns how many invitations it deleted.
   */
  async run(now = new Date(), { limit = CLEARING_PAGE, tenantId }: JobScope = {}): Promise<number> {
    const before = new Date(now.getTime() - KEPT_AFTER_EXPIRY_MS)
    let cleared = 0
    let after: string | undefined
    for (;;) {
      const page = await this.global.invitationsExpired(before, { limit, tenantId, after })
      for (const [tenant, rows] of Map.groupBy(page, (row) => row.tenantId)) {
        try {
          cleared += await this.context.run(() =>
            this.context.withTenant(tenant, () =>
              this.invitations.clear(
                rows.map((row) => row.id),
                before,
              ),
            ),
          )
        } catch (error) {
          this.logger.error(`The invitations of tenant ${tenant} stay: ${String(error)}`)
        }
      }
      if (page.length < limit) return cleared
      after = page.at(-1)!.id
    }
  }
}
