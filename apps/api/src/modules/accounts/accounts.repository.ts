import { Inject, Injectable } from '@nestjs/common'
import { type Account, type UpdateAccount } from '@opos/contract'
import { accounts, type Database } from '@opos/db'
import { isLocale } from '@opos/i18n'
import { and, eq, isNotNull } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { APP_DB } from '../../common/database/tokens'
import { unauthenticated } from '../../common/errors/api-error'

const columns = {
  id: accounts.id,
  email: accounts.email,
  firstName: accounts.firstName,
  lastName: accounts.lastName,
  publicName: accounts.publicName,
  locale: accounts.locale,
  theme: accounts.theme,
  mfaEnabledAt: accounts.mfaEnabledAt,
}

type Row = { [K in keyof typeof columns]: (typeof accounts.$inferSelect)[K] }

// A locale written by the sign-up trigger is not validated; an unsupported one means "detect".
const toAccount = ({ mfaEnabledAt, ...row }: Row): Account => ({
  ...row,
  locale: isLocale(row.locale) ? row.locale : null,
  mfaEnabled: mfaEnabledAt !== null,
})

/**
 * `accounts` has no RLS: it is read and written on the opos_app pool outside a
 * tenant transaction. The token lookups and `localeForHook` look an account up by id, the `sub`
 * of a verified token, the user of a session Supabase Auth has just issued or the user of a verified
 * hook payload; every other method works on the account in the request store, so no caller can pass
 * another account's id.
 */
@Injectable()
export class AccountsRepository {
  constructor(
    @Inject(APP_DB) private readonly db: Database,
    private readonly context: TenantContextService,
  ) {}

  /**
   * For the sign-in routes of `AuthService` and
   * `GoogleAuthService`, with the user of a session Supabase Auth has just issued: the account of
   * that id. No id a browser sent reaches it.
   */
  async findForToken(sub: string): Promise<Account | undefined> {
    const [row] = await this.db.select(columns).from(accounts).where(eq(accounts.id, sub))
    return row && toAccount(row)
  }

  /** Reads the account and its MFA cutoff together, using the verified access token's subject. */
  async findForAccessToken(sub: string) {
    const [row] = await this.db
      .select({ ...columns, mfaProofCutoff: accounts.mfaProofCutoff })
      .from(accounts)
      .where(eq(accounts.id, sub))
    if (!row) return undefined
    const { mfaProofCutoff, ...account } = row
    return { account: toAccount(account), mfaProofCutoff }
  }

  /**
   * For the send-email hook only: the chosen locale of the user a payload signed with the hook
   * secret names. A user Supabase Auth is still creating has no committed row yet.
   */
  async localeForHook(id: string): Promise<string | null> {
    const [row] = await this.db
      .select({ locale: accounts.locale })
      .from(accounts)
      .where(eq(accounts.id, id))
    return row?.locale ?? null
  }

  /**
   * The signed-in account's email once it is confirmed, else nothing: matching by email counts
   * only a confirmed address.
   */
  async confirmedEmail(): Promise<string | undefined> {
    const { id } = this.context.account()
    const [row] = await this.db
      .select({ email: accounts.email })
      .from(accounts)
      .where(and(eq(accounts.id, id), isNotNull(accounts.emailConfirmedAt)))
    return row?.email
  }

  /** Changes the signed-in account; an account deleted since the guard ran answers 401. */
  async updateCurrent(changes: UpdateAccount): Promise<Account> {
    const { id } = this.context.account()
    const query =
      Object.keys(changes).length === 0
        ? this.db.select(columns).from(accounts).where(eq(accounts.id, id))
        : this.db.update(accounts).set(changes).where(eq(accounts.id, id)).returning(columns)
    const [row] = await query
    if (!row) throw unauthenticated('The account no longer exists')
    return toAccount(row)
  }
}
