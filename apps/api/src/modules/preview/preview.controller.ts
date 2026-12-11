import { Controller } from '@nestjs/common'
import { contract, type PreviewEdition } from '@opos/contract'
import { Implement, implement } from '@orpc/nest'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { RequireEdition } from '../../common/decorators/require-edition.decorator'
import { RequireTenant } from '../../common/decorators/require-tenant.decorator'
import { AccessRepository } from '../../common/permissions/access.repository'
import {
  decideEdition,
  type EditionAccess,
  seesEdition,
} from '../../common/permissions/permissions'
import { OfferService } from '../checkout/offer.service'
import { OrdersRepository } from '../checkout/orders.repository'
import { EditionMapRepository } from '../edition-map/edition-map.repository'
import { PartnersRepository } from '../partners/partners.repository'
import { QuestionsRepository } from '../questions/questions.repository'
import { PreviewRepository } from './preview.repository'

/**
 * What the orgs of an edition see of it before it is public
 * (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md): the editions the panel opens
 * to the account, and each part of one under the permission that holds it in the panel, answered
 * as its public route answers it, the edition published or not.
 */
@Controller()
export class PreviewController {
  constructor(
    private readonly context: TenantContextService,
    private readonly access: AccessRepository,
    private readonly editions: PreviewRepository,
    private readonly partners: PartnersRepository,
    private readonly questions: QuestionsRepository,
    private readonly map: EditionMapRepository,
    private readonly offers: OfferService,
    private readonly orders: OrdersRepository,
  ) {}

  @Implement(contract.preview.editions)
  @RequireTenant()
  seen() {
    return implement(contract.preview.editions).handler(async () => {
      const membership = this.context.membership()
      const rows: ReadonlyMap<string, EditionAccess> = membership
        ? await this.access.editionRows(membership.id)
        : new Map()
      return (await this.editions.editions()).flatMap((edition): PreviewEdition[] => {
        const access = rows.get(edition.id) ?? null
        if (!seesEdition(membership, access)) return []
        const reads = (resource: 'editionPage' | 'tickets') =>
          decideEdition(membership, access, resource, 'read') === 'allow'
        return [{ ...edition, reads: { page: reads('editionPage'), shop: reads('tickets') } }]
      })
    })
  }

  @Implement(contract.preview.partners)
  @RequireEdition('editionPage', 'read')
  shownPartners() {
    return implement(contract.preview.partners).handler(({ input }) =>
      this.partners.shown(input.params.editionId),
    )
  }

  @Implement(contract.preview.questions)
  @RequireEdition('editionPage', 'read')
  shownQuestions() {
    return implement(contract.preview.questions).handler(({ input }) =>
      this.questions.shown(input.params.editionId),
    )
  }

  @Implement(contract.preview.gettingThere)
  @RequireEdition('editionPage', 'read')
  gettingThere() {
    return implement(contract.preview.gettingThere).handler(({ input }) =>
      this.map.gettingThere(input.params.editionId),
    )
  }

  /**
   * A shop in test mode offers its orgs what they order from, through the test account
   * (docs/specs/0023-test-a-shop-with-a-test-account.md, O1); any other its preview, at the moment
   * its org asks for (docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md).
   */
  @Implement(contract.preview.shop)
  @RequireEdition('tickets', 'read')
  shop() {
    return implement(contract.preview.shop).handler(async ({ input }) => {
      const tenantId = this.context.tenant().id
      const { editionId } = input.params
      if (await this.orders.testing(tenantId, editionId)) {
        // Its orgs order from it now: no other moment is shown.
        const now = new Date()
        return {
          ...(await this.offers.test(tenantId, editionId, now)),
          at: now.toISOString(),
          moments: [],
        }
      }
      const { at } = input.query
      return this.offers.preview(tenantId, editionId, at === undefined ? undefined : new Date(at))
    })
  }
}
