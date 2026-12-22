import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { MailModule } from '../mail/mail.module'
import { InvitationClearing } from './invitation-clearing.service'
import { InvitationsController } from './invitations.controller'
import { InvitationsRepository } from './invitations.repository'
import { InvitationsService } from './invitations.service'
import { MembersController } from './members.controller'
import { MembersRepository } from './members.repository'
import { PendingInvitationsController } from './pending-invitations.controller'
import { TenantsController } from './tenants.controller'
import { TenantsRepository } from './tenants.repository'

@Module({
  imports: [AuthModule, MailModule],
  controllers: [
    TenantsController,
    MembersController,
    PendingInvitationsController,
    InvitationsController,
  ],
  providers: [
    TenantsRepository,
    MembersRepository,
    InvitationsRepository,
    InvitationsService,
    InvitationClearing,
  ],
  exports: [MembersRepository],
})
export class TenantsModule {}
