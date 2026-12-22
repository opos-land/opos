import { Controller } from '@nestjs/common'
import { contract } from '@opos/contract'
import { Implement, implement } from '@orpc/nest'
import { RequireTenant } from '../../common/decorators/require-tenant.decorator'
import { InvitationsService } from './invitations.service'

/** The invitations of the convention not yet accepted, as its team manages them. */
@Controller()
export class PendingInvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Implement(contract.tenants.invitations.list)
  @RequireTenant('settings', 'read')
  list() {
    return implement(contract.tenants.invitations.list).handler(() => this.invitations.list())
  }

  @Implement(contract.tenants.invitations.resend)
  @RequireTenant('settings', 'write')
  resend() {
    return implement(contract.tenants.invitations.resend).handler(({ input }) =>
      this.invitations.resend(input.params.invitationId),
    )
  }

  @Implement(contract.tenants.invitations.withdraw)
  @RequireTenant('settings', 'write')
  withdraw() {
    return implement(contract.tenants.invitations.withdraw).handler(({ input }) =>
      this.invitations.withdraw(input.params.invitationId),
    )
  }
}
