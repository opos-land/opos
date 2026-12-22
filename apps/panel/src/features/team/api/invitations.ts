import { type Api } from '../../../shared/lib/api'

export const invitationsOptions = (api: Api) => api.tenants.invitations.list.queryOptions()

export const invitationsKey = (api: Api) => api.tenants.invitations.key()

export const resendInvitationOptions = (api: Api) =>
  api.tenants.invitations.resend.mutationOptions()

export const withdrawInvitationOptions = (api: Api) =>
  api.tenants.invitations.withdraw.mutationOptions()
