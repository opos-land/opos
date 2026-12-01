import { Controller } from '@nestjs/common'
import { contract } from '@opos/contract'
import { Implement, implement } from '@orpc/nest'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { RequireEdition } from '../../common/decorators/require-edition.decorator'
import { notFound } from '../../common/errors/api-error'
import { isUuid } from '../../common/uuid'
import { FilesService } from '../files/files.service'
import { PARTNER_LOGO_KIND } from '../files/kinds'
import { ServesFile, TakesFile } from '../files/takes-file.decorator'
import { PartnersRepository } from './partners.repository'

/**
 * The partners of an edition, in the sections the organizers name, behind the permission of the
 * edition's page (docs/specs/0018-edition-partners.md). A partner has one logo, put and
 * taken away with its file in the transaction of its route.
 */
@Controller()
export class PartnersController {
  constructor(
    private readonly partners: PartnersRepository,
    private readonly files: FilesService,
    private readonly context: TenantContextService,
  ) {}

  /** Releases the files of logos whose rows went, in the transaction that took them. */
  private async release(editionId: string, fileIds: readonly string[]) {
    for (const fileId of fileIds) await this.files.release(PARTNER_LOGO_KIND, fileId, editionId)
  }

  @Implement(contract.partners.sections.list)
  @RequireEdition('editionPage', 'read')
  listSections() {
    return implement(contract.partners.sections.list).handler(({ input }) =>
      this.partners.sections(input.params.editionId),
    )
  }

  @Implement(contract.partners.sections.create)
  @RequireEdition('editionPage', 'write')
  createSection() {
    return implement(contract.partners.sections.create).handler(({ input }) =>
      this.partners.createSection(input.params.editionId, input.body.name),
    )
  }

  @Implement(contract.partners.sections.update)
  @RequireEdition('editionPage', 'write')
  updateSection() {
    return implement(contract.partners.sections.update).handler(({ input }) =>
      this.partners.updateSection(input.params.editionId, input.params.sectionId, input.body),
    )
  }

  @Implement(contract.partners.sections.remove)
  @RequireEdition('editionPage', 'write')
  removeSection() {
    return implement(contract.partners.sections.remove).handler(async ({ input }) => {
      const { editionId, sectionId } = input.params
      // Its partners and their logos went with it: their files go in the same transaction.
      await this.release(editionId, await this.partners.removeSection(editionId, sectionId))
    })
  }

  @Implement(contract.partners.partners.create)
  @RequireEdition('editionPage', 'write')
  create() {
    return implement(contract.partners.partners.create).handler(({ input }) =>
      this.partners.create(input.params.editionId, input.body),
    )
  }

  @Implement(contract.partners.partners.update)
  @RequireEdition('editionPage', 'write')
  update() {
    return implement(contract.partners.partners.update).handler(({ input }) =>
      this.partners.update(input.params.editionId, input.params.partnerId, input.body),
    )
  }

  @Implement(contract.partners.partners.remove)
  @RequireEdition('editionPage', 'write')
  remove() {
    return implement(contract.partners.partners.remove).handler(async ({ input }) => {
      const { editionId, partnerId } = input.params
      const stored = await this.partners.get(editionId, partnerId)
      await this.partners.remove(editionId, stored)
      await this.release(editionId, stored.logo ? [stored.logo.fileId] : [])
    })
  }

  /**
   * The new logo takes the place of the old in one transaction: the old row and its file go, the
   * file just received is kept and pointed at. A rollback keeps the logo the partner had. The file
   * was received before this transaction: when the partner is not there nothing is kept, and the
   * sweep removes the bytes.
   */
  @Implement(contract.partners.partners.putLogo)
  @RequireEdition('editionPage', 'write')
  @TakesFile(PARTNER_LOGO_KIND)
  putLogo() {
    return implement(contract.partners.partners.putLogo).handler(async ({ input }) => {
      const { editionId, partnerId } = input.params
      const stored = await this.partners.get(editionId, partnerId)
      const old = await this.partners.clearLogo(editionId, stored.id)
      if (old) await this.release(editionId, [old])
      const kept = await this.files.keep(this.files.received(), editionId)
      await this.partners.setLogo(editionId, stored.id, kept.id)
      return this.partners.get(editionId, stored.id)
    })
  }

  @Implement(contract.partners.partners.removeLogo)
  @RequireEdition('editionPage', 'write')
  removeLogo() {
    return implement(contract.partners.partners.removeLogo).handler(async ({ input }) => {
      const { editionId, partnerId } = input.params
      const stored = await this.partners.get(editionId, partnerId)
      const fileId = await this.partners.clearLogo(editionId, stored.id)
      if (!fileId) throw notFound('logo')
      await this.release(editionId, [fileId])
    })
  }

  /**
   * The logo of a partner for the edition's orgs, of a hidden partner and of an unpublished
   * edition too: what they are setting up before anyone else sees it. Only a file a partner of
   * this edition points at is read; the check runs in a short transaction of the tenant, and the
   * storage is then read outside every transaction. No cache keeps the answer.
   */
  @Implement(contract.partners.partners.file)
  @RequireEdition('editionPage', 'read')
  @ServesFile()
  file() {
    return implement(contract.partners.partners.file).handler(async ({ input }) => {
      const { editionId, fileId, variant } = input.params
      if (!isUuid(fileId)) throw notFound('file')
      const found = await this.context.withTenant(this.context.tenant().id, () =>
        this.partners.logoFile(editionId, fileId),
      )
      if (!found) throw notFound('file')
      const file = await this.files.open(PARTNER_LOGO_KIND, found, { variant, editionId })
      return this.files.answer(file, { forEveryone: false })
    })
  }
}
