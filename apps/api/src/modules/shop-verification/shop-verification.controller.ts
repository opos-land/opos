import { Controller } from '@nestjs/common'
import { contract } from '@opos/contract'
import { Implement, implement } from '@orpc/nest'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { ApiError, notFound, suspendedAsNotFound } from '../../common/errors/api-error'
import { RouteRateLimiter } from '../../common/rate-limit/route-rate-limit'
import { isUuid } from '../../common/uuid'
import { FilesService } from '../files/files.service'
import { type PictureKind, ShopVerification } from './shop-verification.service'

/** Whether a token was refused because it opens nothing: what the address it came from is charged. */
const opensNothing = (error: unknown) =>
  error instanceof ApiError && error.code === 'request.not-found'

/**
 * The routes of a shop's verification link (docs/specs/0031-shop-verification-link.md), open to
 * whoever holds the token. It travels in the body, so no address of the API carries it. A token
 * that opens nothing is counted against the client's address; one that opens, against its link.
 */
@Controller()
export class ShopVerificationController {
  constructor(
    private readonly verification: ShopVerification,
    private readonly limiter: RouteRateLimiter,
    private readonly context: TenantContextService,
    private readonly files: FilesService,
  ) {}

  @Implement(contract.shopVerification.open)
  open() {
    return implement(contract.shopVerification.open).handler(({ input }) =>
      this.limiter.counting(
        'shopVerificationOpens',
        `ip:${this.context.clientAddress()}`,
        () => this.verification.open(input.body.token),
        opensNothing,
      ),
    )
  }

  /**
   * A picture of the link's edition, in one of its sizes, kept by no cache: the answer depends on
   * a secret, and the link ends. The link and the file are checked in a short transaction of the
   * link's tenant, and the storage is then read outside every transaction. A file that is not the
   * edition's is not charged to the address: the token was right.
   */
  private async served(kind: PictureKind, token: string, fileId: string, variant: string) {
    if (!isUuid(fileId)) throw notFound('file')
    const shown = await this.limiter.counting(
      'shopVerificationOpens',
      `ip:${this.context.clientAddress()}`,
      () => this.verification.picture(token, kind, fileId),
      opensNothing,
    )
    if (!shown) throw notFound('file')
    const file = await this.files
      .open(shown.kind, shown.fileId, {
        variant,
        editionId: shown.editionId,
        tenantId: shown.tenantId,
      })
      .catch(suspendedAsNotFound('verification link'))
    return this.files.answer(file, { forEveryone: false })
  }

  @Implement(contract.shopVerification.merchandiseFile)
  merchandiseFile() {
    return implement(contract.shopVerification.merchandiseFile).handler(({ input }) =>
      this.served('merchandise', input.body.token, input.params.fileId, input.params.variant),
    )
  }

  @Implement(contract.shopVerification.addOnFile)
  addOnFile() {
    return implement(contract.shopVerification.addOnFile).handler(({ input }) =>
      this.served('add-on', input.body.token, input.params.fileId, input.params.variant),
    )
  }

  @Implement(contract.shopVerification.partnerFile)
  partnerFile() {
    return implement(contract.shopVerification.partnerFile).handler(({ input }) =>
      this.served('partner', input.body.token, input.params.fileId, input.params.variant),
    )
  }
}
