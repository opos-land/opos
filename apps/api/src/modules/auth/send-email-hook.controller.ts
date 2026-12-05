import {
  Controller,
  HttpCode,
  Inject,
  Logger,
  type OnApplicationShutdown,
  Post,
  Req,
} from '@nestjs/common'
import { ENV, type Env } from '../../config/env'
import { ApiError } from '../../common/errors/api-error'
import { AccountsRepository } from '../accounts/accounts.repository'
import { MailService } from '../mail/mail.service'
import { mailFailure } from '../mail/mail-failure'
import { recipientLocale } from '../mail/recipient-locale'
import { verifyHookSignature } from './hook-signature'
import { hookEmails, sendEmailHookPayload } from './send-email-hook'

interface HookRequest {
  headers: Record<string, string | string[] | undefined>
  rawBody?: Buffer
}

/**
 * Supabase Auth sends no email itself: it calls this hook for every message. Outside
 * the oRPC contract, called server to server only. A status outside 2xx makes Supabase Auth report
 * the send as failed.
 *
 * The hook answers once the email is on its way, not once it is sent: Supabase Auth calls it for an
 * address it knows alone, and an answer that waited for SMTP would tell by its time which addresses
 * those are. A failed send is logged; the routes that mail answer the same whatever happened to it.
 */
@Controller('hooks')
export class SendEmailHookController implements OnApplicationShutdown {
  private readonly logger = new Logger(SendEmailHookController.name)
  /** The sends still under way, which a shutdown waits for, each within its deadline. */
  private readonly sending = new Set<Promise<void>>()

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly accounts: AccountsRepository,
    private readonly mail: MailService,
  ) {}

  @Post('send-email')
  @HttpCode(200)
  async send(@Req() req: HookRequest): Promise<Record<string, never>> {
    const body = verifyHookSignature(this.env.SEND_EMAIL_HOOK_SECRET, req.rawBody, req.headers)
    if (body === undefined) {
      throw new ApiError(401, 'session.invalid', 'Missing or invalid send-email hook signature')
    }
    const parsed = sendEmailHookPayload.safeParse(body)
    if (!parsed.success) {
      throw new ApiError(400, 'request.invalid', 'Malformed send-email hook payload')
    }
    const { user, email_data: data } = parsed.data
    const emails = hookEmails(parsed.data, {
      portalUrl: this.env.PORTAL_URL,
      panelUrl: this.env.PANEL_URL,
    })
    if (!emails) {
      throw new ApiError(
        400,
        'request.invalid',
        `Unsupported email_action_type ${data.email_action_type}`,
      )
    }

    const locale = recipientLocale({
      account: await this.accounts.localeForHook(user.id),
      signUp: user.user_metadata?.locale,
    })
    const send = Promise.all(emails.map((email) => this.mail.sendLinkEmail({ ...email, locale })))
      .then(() => undefined)
      .catch((error: unknown) => {
        // The nodemailer error itself is not logged, as its message quotes the recipient.
        this.logger.error(`The email was not sent: ${mailFailure(error)}`)
      })
      .finally(() => this.sending.delete(send))
    this.sending.add(send)
    return {}
  }

  async onApplicationShutdown() {
    await Promise.all(this.sending)
  }
}
