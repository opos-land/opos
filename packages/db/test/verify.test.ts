import type postgres from 'postgres'
import { describe, expect, it } from 'vitest'
import { RUNTIME_TIMEOUTS } from '../src/client'
import { verifyDatabase } from '../src/verify'
import { migrator, supabaseAdmin } from './db'

class Rollback extends Error {}

/**
 * Runs `change` as postgres, or as a more privileged role for what postgres may not grant,
 * verifies the result, then rolls everything back.
 */
async function problemsAfter(
  change: (sql: postgres.TransactionSql) => Promise<unknown>,
  as: postgres.Sql = migrator,
) {
  let problems: string[] = []
  await as
    .begin(async (sql) => {
      await change(sql)
      problems = await verifyDatabase(sql)
      throw new Rollback()
    })
    .catch((error: unknown) => {
      if (!(error instanceof Rollback)) throw error
    })
  return problems
}

/** Expects the verification, after `change`, to report a problem matching `pattern`. */
async function expectProblem(
  change: (sql: postgres.TransactionSql) => Promise<unknown>,
  pattern: RegExp,
  as: postgres.Sql = migrator,
) {
  expect((await problemsAfter(change, as)).join('\n')).toMatch(pattern)
}

/** What a Supabase project starts with: an event trigger running a function that lives in public. */
const installEnsureRls = (sql: postgres.TransactionSql) =>
  sql.unsafe(`
    create function public.rls_auto_enable() returns event_trigger
      language plpgsql as 'begin end';
    create event trigger ensure_rls on ddl_command_end execute function public.rls_auto_enable();
  `)

const tenantTable = (name: string) => `
  create table public.${name} (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references public.tenants (id)
  );
`

const isolated = (name: string) => `
  alter table public.${name} enable row level security;
  alter table public.${name} force row level security;
  create policy tenant_isolation on public.${name}
    using (tenant_id = (select current_setting('app.tenant_id')::uuid))
    with check (tenant_id = (select current_setting('app.tenant_id')::uuid));
`

describe('verifyDatabase', () => {
  it('reports no problem on the migrated schema', async () => {
    expect(await problemsAfter(async () => {})).toEqual([])
  })

  it('accepts a tenant table that follows the isolation rules', async () => {
    const problems = await problemsAfter((sql) =>
      sql.unsafe(`${tenantTable('verify_probe')}; ${isolated('verify_probe')}`),
    )
    expect(problems).toEqual([])
  })

  describe('row level security', () => {
    it('reports a tenant table without RLS', async () => {
      const problems = await problemsAfter((sql) => sql.unsafe(tenantTable('verify_probe')))
      expect(problems.join('\n')).toMatch(/without enabled and forced RLS: verify_probe/)
    })

    it('reports a tenant table with RLS enabled but not forced', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`
          ${tenantTable('verify_probe')}; ${isolated('verify_probe')}
          alter table public.verify_probe no force row level security;
        `),
      )
      expect(problems.join('\n')).toMatch(/without enabled and forced RLS: verify_probe/)
    })

    it('reports a tenant table without the tenant_isolation policy', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`
          ${tenantTable('verify_probe')}
          alter table public.verify_probe enable row level security;
          alter table public.verify_probe force row level security;
        `),
      )
      expect(problems.join('\n')).toMatch(/verify_probe has no tenant_isolation policy/)
    })

    it('reports a tenant_isolation policy with another condition', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`
          ${tenantTable('verify_probe')}
          alter table public.verify_probe enable row level security;
          alter table public.verify_probe force row level security;
          create policy tenant_isolation on public.verify_probe using (true) with check (true);
        `),
      )
      expect(problems.join('\n')).toMatch(/verify_probe\.tenant_isolation must be/)
    })

    it('reports a public table that is neither a tenant table nor global', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`create table public.verify_probe (id uuid primary key, edition_id uuid)`),
      )
      expect(problems.join('\n')).toMatch(/neither tenant tables nor global: verify_probe/)
    })

    it('reports a partitioned tenant table without RLS', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`
          create table public.verify_probe (id uuid not null, tenant_id uuid not null)
            partition by hash (tenant_id)
        `),
      )
      expect(problems.join('\n')).toMatch(/without enabled and forced RLS: verify_probe/)
    })

    it('reports a view that does not run as its caller', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`create view public.verify_probe as select id, tenant_id from public.editions`),
      )
      expect(problems.join('\n')).toMatch(/without security_invoker: verify_probe/)
    })

    it('accepts a view that runs as its caller', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`
          create view public.verify_probe with (security_invoker = true)
            as select id, tenant_id from public.editions
        `),
      )
      expect(problems).toEqual([])
    })

    it.each(['on', '1', 'yes', 't', 'TRU', 'y'])(
      'accepts a view with security_invoker = %s, as Postgres stores the value as written',
      async (value) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`
            create view public.verify_probe with (security_invoker = ${value})
              as select id, tenant_id from public.editions
          `),
        )
        expect(problems).toEqual([])
      },
    )

    it.each(['off', 'f', 'no', '0'])('reports a view with security_invoker = %s', async (value) => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`
          create view public.verify_probe with (security_invoker = ${value})
            as select id, tenant_id from public.editions
        `),
      )
      expect(problems.join('\n')).toMatch(/without security_invoker: verify_probe/)
    })

    it('reports a materialized view, which RLS cannot cover', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(
          `create materialized view public.verify_probe as select id, tenant_id from public.editions`,
        ),
      )
      expect(problems.join('\n')).toMatch(/Materialized views in public: verify_probe/)
    })
  })

  describe('security definer functions', () => {
    const definer = (options: string) => `
      create function public.verify_probe() returns integer
        language sql security definer ${options} as 'select 1';
    `

    it('accepts one with a pinned search_path that no runtime role executes', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`
          ${definer(`set search_path = ''`)}
          revoke execute on function public.verify_probe() from public;
        `),
      )
      expect(problems).toEqual([])
    })

    it('reports one without a pinned search_path', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`
          ${definer('')}
          revoke execute on function public.verify_probe() from public;
        `),
      )
      expect(problems.join('\n')).toMatch(/without a pinned search_path: verify_probe/)
    })

    it('reports one that every role may execute through PUBLIC', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`
          ${definer(`set search_path = ''`)}
          grant execute on function public.verify_probe() to public;
        `),
      )
      expect(problems.join('\n')).toMatch(
        /executable by opos_app, opos_app_global, opos_admin, .*: verify_probe/,
      )
    })

    it.each(['opos_app_global', 'opos_admin'])('reports one granted to %s', async (role) => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`
          ${definer(`set search_path = ''`)}
          revoke execute on function public.verify_probe() from public;
          grant execute on function public.verify_probe() to ${role};
        `),
      )
      expect(problems.join('\n')).toMatch(new RegExp(`executable by ${role}: verify_probe`))
    })
  })

  describe('policies', () => {
    it('reports a permissive policy besides tenant_isolation', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`create policy everything on public.editions for select using (true)`),
      )
      expect(problems.join('\n')).toMatch(/besides tenant_isolation: editions\.everything/)
    })
  })

  describe('runtime privileges', () => {
    it('reports a write granted to opos_app_global', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant insert on public.editions to opos_app_global`),
      )
      expect(problems.join('\n')).toMatch(/opos_app_global INSERT on editions/)
    })

    it('reports a read of accounts granted to opos_app_global', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant select on public.accounts to opos_app_global`),
      )
      expect(problems.join('\n')).toMatch(/opos_app_global SELECT on accounts/)
    })

    it('reports a read of account_recovery_codes granted to opos_app_global', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant select on public.account_recovery_codes to opos_app_global`),
      )
      expect(problems.join('\n')).toMatch(/opos_app_global SELECT on account_recovery_codes/)
    })

    it.each(['code_hash', 'account_id', 'created_at'])(
      'reports opos_app holding update on account_recovery_codes.%s, which is not used_at',
      async (column) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`grant update (${column}) on public.account_recovery_codes to opos_app`),
        )
        expect(problems.join('\n')).toMatch(
          new RegExp(`opos_app UPDATE \\(${column}\\) on account_recovery_codes`),
        )
      },
    )

    it('reports a table-level update on account_recovery_codes granted to opos_app', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant update on public.account_recovery_codes to opos_app`),
      )
      expect(problems.join('\n')).toMatch(/opos_app UPDATE on account_recovery_codes/)
    })

    it('reports opos_app holding update on accounts.mfa_enabled_at', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant update (mfa_enabled_at) on public.accounts to opos_app`),
      )
      expect(problems.join('\n')).toMatch(/opos_app UPDATE \(mfa_enabled_at\) on accounts/)
    })

    it('reports a delete opos_app does not need', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant delete on public.tenants to opos_app`),
      )
      expect(problems.join('\n')).toMatch(/opos_app DELETE on tenants/)
    })

    it.each(['uploaded_files', 'account_files'])(
      'reports opos_app updating %s, whose files never change',
      async (table) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`grant update (name) on public.${table} to opos_app`),
        )
        expect(problems.join('\n')).toMatch(new RegExp(`opos_app UPDATE \\(name\\) on ${table}`))
      },
    )

    it.each(['uploaded_files', 'account_files'])(
      'reports opos_app_global reading a file name of %s, which the sweep never reads',
      async (table) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`grant select (name) on public.${table} to opos_app_global`),
        )
        expect(problems.join('\n')).toMatch(
          new RegExp(`opos_app_global SELECT \\(name\\) on ${table}`),
        )
      },
    )

    it('reports opos_app updating tenant_logos, whose row is replaced and never changed', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe('grant update (file_id) on public.tenant_logos to opos_app'),
      )
      expect(problems.join('\n')).toMatch(/opos_app UPDATE \(file_id\) on tenant_logos/)
    })

    it.each([
      ['editions', 'venue_name'],
      ['editions', 'venue_address'],
      ['tenant_logos', 'created_at'],
      ['uploaded_files', 'sha256'],
    ])(
      'reports opos_app_global reading %s.%s, which the list of editions never shows',
      async (table, column) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`grant select (${column}) on public.${table} to opos_app_global`),
        )
        expect(problems.join('\n')).toMatch(
          new RegExp(`opos_app_global SELECT \\(${column}\\) on ${table}`),
        )
      },
    )

    // The setup of the shop (docs/specs/0002-shop-setup.md): each grant it must not hold.
    it.each([
      [
        'the currency of a seller, which is PLN alone',
        'update (currency) on public.shop_sellers',
        /opos_app UPDATE \(currency\) on shop_sellers/,
      ],
      [
        'the credentials of a provider account, replaced by a new row',
        'update (credentials) on public.payment_provider_accounts',
        /opos_app UPDATE \(credentials\) on payment_provider_accounts/,
      ],
      [
        'the kind of a document',
        'update (kind) on public.edition_documents',
        /opos_app UPDATE \(kind\) on edition_documents/,
      ],
      [
        'the file of a published version',
        'update (file_id) on public.edition_document_versions',
        /opos_app UPDATE \(file_id\) on edition_document_versions/,
      ],
    ])('reports opos_app updating %s', async (_, grant, report) => {
      const problems = await problemsAfter((sql) => sql.unsafe(`grant ${grant} to opos_app`))
      expect(problems.join('\n')).toMatch(report)
    })

    it.each(['shop_sellers', 'edition_shops', 'edition_document_versions'])(
      'reports opos_app deleting from %s, whose rows go only with what owns them',
      async (table) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`grant delete on public.${table} to opos_app`),
        )
        expect(problems.join('\n')).toMatch(new RegExp(`opos_app DELETE on ${table}`))
      },
    )

    it.each([
      ['payment_provider_accounts', 'credentials'],
      ['payment_provider_accounts', 'provider'],
      ['shop_sellers', 'contact_email'],
      ['edition_consents', 'text'],
    ])(
      'reports opos_app_global reading %s.%s, which no cross-tenant query needs',
      async (table, column) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`grant select (${column}) on public.${table} to opos_app_global`),
        )
        expect(problems.join('\n')).toMatch(
          new RegExp(`opos_app_global SELECT \\(${column}\\) on ${table}`),
        )
      },
    )

    // The catalog (docs/specs/0003-catalog.md): each grant it must not hold.
    it.each([
      ['the edition of a ticket type', 'edition_id', 'ticket_types'],
      [
        'the amount of a price tier, replaced with its list',
        'amount_minor',
        'ticket_type_price_tiers',
      ],
      ['the add-on a ticket type offers', 'add_on_id', 'ticket_type_add_ons'],
      ['the item of an axis', 'merchandise_item_id', 'merchandise_option_axes'],
      ['the axis of a value', 'axis_id', 'merchandise_option_values'],
      ['the item of a variant', 'merchandise_item_id', 'merchandise_variants'],
      ['the value of a variant', 'option_value_id', 'merchandise_variant_values'],
      ['the file of a picture', 'file_id', 'merchandise_item_pictures'],
      ['the file of a size chart', 'file_id', 'merchandise_size_charts'],
      ['the edition of a custom field', 'edition_id', 'edition_custom_fields'],
    ])('reports opos_app updating %s', async (_, column, table) => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant update (${column}) on public.${table} to opos_app`),
      )
      expect(problems.join('\n')).toMatch(new RegExp(`opos_app UPDATE \\(${column}\\) on ${table}`))
    })

    // An edition's partners (docs/specs/0018-edition-partners.md): each grant they must not hold.
    it.each([
      ['the edition of a section', 'edition_id', 'partner_sections'],
      ['the edition of a partner', 'edition_id', 'partners'],
      ['the section of a partner', 'section_id', 'partners'],
      ['the file of a logo', 'file_id', 'partner_logos'],
      ['the partner of a logo', 'partner_id', 'partner_logos'],
    ])('reports opos_app updating %s', async (_, column, table) => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant update (${column}) on public.${table} to opos_app`),
      )
      expect(problems.join('\n')).toMatch(new RegExp(`opos_app UPDATE \\(${column}\\) on ${table}`))
    })

    // An edition's map (docs/specs/0021-edition-map.md): an entry never moves to another edition.
    it.each([
      ['the edition of a travel option', 'edition_id', 'edition_travel_options'],
      ['the tenant of a travel option', 'tenant_id', 'edition_travel_options'],
      ['the edition of a spot', 'edition_id', 'edition_spots'],
      ['the tenant of a spot', 'tenant_id', 'edition_spots'],
    ])('reports opos_app updating %s', async (_, column, table) => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant update (${column}) on public.${table} to opos_app`),
      )
      expect(problems.join('\n')).toMatch(new RegExp(`opos_app UPDATE \\(${column}\\) on ${table}`))
    })

    // The previews of shared links (docs/specs/0024-link-previews.md): a picture is put and taken
    // away, never changed.
    it.each([
      ['the file of a convention picture', 'file_id', 'tenant_link_preview_images'],
      ['the file of an edition picture', 'file_id', 'edition_link_preview_images'],
      ['the page of an edition picture', 'page', 'edition_link_preview_images'],
      ['the edition of an edition picture', 'edition_id', 'edition_link_preview_images'],
    ])('reports opos_app updating %s', async (_, column, table) => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant update (${column}) on public.${table} to opos_app`),
      )
      expect(problems.join('\n')).toMatch(new RegExp(`opos_app UPDATE \\(${column}\\) on ${table}`))
    })

    it.each([
      ['tenants', 'link_preview_description'],
      ['editions', 'link_preview_description'],
      ['edition_shops', 'link_preview_description'],
      ['edition_link_preview_images', 'page'],
      ['partners', 'name'],
      ['partner_logos', 'partner_id'],
      ['edition_travel_options', 'name'],
      ['edition_spots', 'name'],
    ])(
      'reports opos_app_global reading %s.%s, which no cross-tenant query needs',
      async (table, column) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`grant select (${column}) on public.${table} to opos_app_global`),
        )
        expect(problems.join('\n')).toMatch(
          new RegExp(`opos_app_global SELECT \\(${column}\\) on ${table}`),
        )
      },
    )

    // A variant's values go with the variant or with the value, by the cascade of their keys:
    // the application role deletes none by itself, so a variant never loses one of its axes.
    it('reports opos_app deleting from merchandise_variant_values', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe('grant delete on public.merchandise_variant_values to opos_app'),
      )
      expect(problems.join('\n')).toMatch(/opos_app DELETE on merchandise_variant_values/)
    })

    it.each([
      ['ticket_types', 'name'],
      ['merchandise_items', 'amount_minor'],
      ['merchandise_item_pictures', 'merchandise_item_id'],
      ['edition_custom_fields', 'label'],
      ['edition_shops', 'sales_closed_message'],
      ['edition_shops', 'opening_hours'],
    ])(
      'reports opos_app_global reading %s.%s, which no cross-tenant query needs',
      async (table, column) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`grant select (${column}) on public.${table} to opos_app_global`),
        )
        expect(problems.join('\n')).toMatch(
          new RegExp(`opos_app_global SELECT \\(${column}\\) on ${table}`),
        )
      },
    )

    // Orders (docs/specs/0004-checkout-and-orders.md): each grant the application role must
    // not hold.
    it.each([
      ['the number of an order', 'number', 'orders'],
      ['the total of an order', 'total_minor', 'orders'],
      // What a manual order was recorded with, the item a line names and the code a QR code
      // holds: order management changes none of them.
      ['the reason of a manual order', 'manual_reason', 'orders'],
      ['the note of a manual order', 'note', 'orders'],
      ['the item of a line', 'merchandise_item_id', 'order_lines'],
      ['the code of a QR code', 'code', 'order_qr_codes'],
      ['when an order link expires', 'expires_at', 'order_links'],
      ['when a verification link expires', 'expires_at', 'shop_verification_links'],
      ['the hash of a verification link', 'token_hash', 'shop_verification_links'],
      ['the order an order extends', 'extends_order_id', 'orders'],
      // The key a checkout placed its order with is written once, with the order.
      ['the placement key of an order', 'placement_key_hash', 'orders'],
      // A scanner's name and its end are set once, when it is enabled; the org behind it changes
      // with a new pairing code alone.
      ['the name of a scanner', 'name', 'scanner_devices'],
      ['when a scanner ends', 'expires_at', 'scanner_devices'],
      ['the edition of an order', 'edition_id', 'orders'],
      ['the price of a line', 'amount_minor', 'order_lines'],
      ['what a line sells', 'ticket_type_id', 'order_lines'],
      ['the amount an attempt asked for', 'amount_minor', 'payment_attempts'],
      ['the order of an attempt', 'order_id', 'payment_attempts'],
      ['the account an order is attached to', 'account_id', 'order_accounts'],
      ['the QR code an order carries', 'qr_code_id', 'order_qr_code_orders'],
      ['the version an order accepted', 'document_version_id', 'order_consents'],
      ['the recipient of an email', 'recipient', 'order_emails'],
    ])('reports opos_app updating %s', async (_, column, table) => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant update (${column}) on public.${table} to opos_app`),
      )
      expect(problems.join('\n')).toMatch(new RegExp(`opos_app UPDATE \\(${column}\\) on ${table}`))
    })

    // docs/adr/0138-delete-a-shops-test-orders-when-its-testing-ends.md: a test order goes, and
    // its QR code with it, under a policy that keeps every real order and its code.
    it.each([
      ['orders', 'test_orders_alone'],
      ['order_qr_codes', 'codes_of_test_orders_alone'],
    ])('reports a delete from %s that %s no longer binds', async (table, policy) => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`drop policy ${policy} on public.${table}`),
      )
      expect(problems.join('\n')).toContain(
        `${table} has no restrictive policy ${policy} for DELETE`,
      )
    })

    it.each([
      ['orders', 'test_orders_alone'],
      ['order_qr_codes', 'codes_of_test_orders_alone'],
    ])('reports %s.%s widened to every row, or bound to another role', async (table, policy) => {
      for (const change of [
        `alter policy ${policy} on public.${table} using (true)`,
        `alter policy ${policy} on public.${table} to opos_app, opos_admin`,
      ]) {
        const problems = await problemsAfter((sql) => sql.unsafe(change))
        expect(problems.join('\n'), change).toContain(
          `${table} has no restrictive policy ${policy} for DELETE`,
        )
      }
    })

    it.each(['order_lines', 'payment_attempts', 'order_consents', 'order_emails'])(
      'reports opos_app deleting from %s, whose rows stay for as long as their order does',
      async (table) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`grant delete on public.${table} to opos_app`),
        )
        expect(problems.join('\n')).toMatch(new RegExp(`opos_app DELETE on ${table}`))
      },
    )

    // The reads across tenants this module adds are of identifiers alone: nothing of a buyer.
    it.each([
      ['orders', 'email'],
      ['orders', 'holder_name'],
      ['orders', 'number'],
      ['orders', 'result_token_hash'],
      ['orders', 'placement_key_hash'],
      // An attempt to ask about again is found by its order's identifier: what its provider
      // said of a payment stays in its tenant.
      ['payment_attempts', 'paid_amount_minor'],
      ['payment_attempts', 'information'],
      ['order_emails', 'recipient'],
      ['order_emails', 'kind'],
      // What an email said names its buyer: no read across tenants reaches it.
      ['order_emails', 'subject'],
      ['order_emails', 'body'],
      // An order link is found across tenants by a hash, and nothing of its order is read there.
      ['order_links', 'order_id'],
      ['order_links', 'expires_at'],
      ['shop_verification_links', 'edition_id'],
      ['shop_verification_links', 'expires_at'],
      ['order_qr_codes', 'code'],
      // A scanner is found across tenants by a hash, and nothing of it is read there.
      ['scanner_devices', 'name'],
      ['scanner_devices', 'edition_id'],
      ['scanner_devices', 'expires_at'],
    ])(
      'reports opos_app_global reading %s.%s, which no job of the API needs',
      async (table, column) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`grant select (${column}) on public.${table} to opos_app_global`),
        )
        expect(problems.join('\n')).toMatch(
          new RegExp(`opos_app_global SELECT \\(${column}\\) on ${table}`),
        )
      },
    )

    // The public profile (docs/specs/0016-public-profile.md): an account cannot give itself a
    // public identifier, end its own takedown or start again with a new profile; the API reads
    // nothing a report says; a read across accounts answers neither an email address nor what a
    // takedown says; and the admin changes nothing a profile says.
    it.each([
      'public_id',
      'taken_down_at',
      'taken_down_reason',
      'taken_down_note',
      'taken_down_after_report',
    ])('reports opos_app inserting account_profiles.%s', async (column) => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant insert (${column}) on public.account_profiles to opos_app`),
      )
      expect(problems.join('\n')).toMatch(
        new RegExp(`opos_app INSERT \\(${column}\\) on account_profiles`),
      )
    })

    it.each([
      'account_id',
      'public_id',
      'taken_down_at',
      'taken_down_reason',
      'taken_down_note',
      'taken_down_after_report',
    ])('reports opos_app updating account_profiles.%s', async (column) => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant update (${column}) on public.account_profiles to opos_app`),
      )
      expect(problems.join('\n')).toMatch(
        new RegExp(`opos_app UPDATE \\(${column}\\) on account_profiles`),
      )
    })

    it('reports opos_app deleting a profile, which would end its takedown', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe('grant delete on public.account_profiles to opos_app'),
      )
      expect(problems.join('\n')).toMatch(/opos_app DELETE on account_profiles/)
    })

    it('reports opos_app changing the pointer at an avatar, which is replaced and never changed', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe('grant update (file_id) on public.account_avatars to opos_app'),
      )
      expect(problems.join('\n')).toMatch(/opos_app UPDATE \(file_id\) on account_avatars/)
    })

    it.each(['id', 'reason', 'note', 'email', 'locale', 'created_at'])(
      'reports opos_app reading profile_reports.%s, which the API never reads',
      async (column) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`grant select (${column}) on public.profile_reports to opos_app`),
        )
        expect(problems.join('\n')).toMatch(
          new RegExp(`opos_app SELECT \\(${column}\\) on profile_reports`),
        )
      },
    )

    it('reports a table-level read of the reports granted to opos_app', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe('grant select on public.profile_reports to opos_app'),
      )
      expect(problems.join('\n')).toMatch(/opos_app SELECT on profile_reports/)
    })

    it('reports opos_app closing a report', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe('grant update (closed_at) on public.profile_reports to opos_app'),
      )
      expect(problems.join('\n')).toMatch(/opos_app UPDATE \(closed_at\) on profile_reports/)
    })

    it.each([
      ['accounts', 'locale'],
      ['accounts', 'first_name'],
      ['accounts', 'last_name'],
      ['account_profiles', 'taken_down_note'],
      ['account_profiles', 'review_requested_at'],
      ['profile_reports', 'account_id'],
    ])('reports opos_app_global reading %s.%s', async (table, column) => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant select (${column}) on public.${table} to opos_app_global`),
      )
      expect(problems.join('\n')).toMatch(
        new RegExp(`opos_app_global SELECT \\(${column}\\) on ${table}`),
      )
    })

    it.each([
      ['accounts', 'email'],
      ['accounts', 'first_name'],
      ['accounts', 'last_name'],
      ['account_profiles', 'description'],
      ['account_profiles', 'public_id'],
      ['profile_reports', 'note'],
    ])('reports opos_admin updating %s.%s', async (table, column) => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant update (${column}) on public.${table} to opos_admin`),
      )
      expect(problems.join('\n')).toMatch(
        new RegExp(`opos_admin UPDATE \\(${column}\\) on ${table}`),
      )
    })

    it.each(['account_profiles', 'account_avatars', 'profile_reports'])(
      'reports RLS on %s, a global table',
      async (table) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`alter table public.${table} enable row level security`),
        )
        expect(problems.join('\n')).toMatch(new RegExp(`Global tables with RLS on: ${table}`))
      },
    )

    it('reports RLS on account_files, a global table', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`alter table public.account_files enable row level security`),
      )
      expect(problems.join('\n')).toMatch(/Global tables with RLS on: account_files/)
    })

    it('reports a table-level update granted to opos_app', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant update on public.editions to opos_app`),
      )
      expect(problems.join('\n')).toMatch(/opos_app UPDATE on editions/)
    })

    it.each(['anon', 'authenticated', 'service_role'])(
      'reports any privilege of %s on a public table',
      async (role) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`grant select on public.tenants to ${role}`),
        )
        expect(problems.join('\n')).toMatch(new RegExp(`${role} SELECT on tenants`))
      },
    )

    it('reports a table-level read granted to opos_app_global', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant select on public.editions to opos_app_global`),
      )
      expect(problems.join('\n')).toMatch(/opos_app_global SELECT on editions/)
    })

    it('reports a table-level read of order_accounts granted to opos_app_global', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant select on public.order_accounts to opos_app_global`),
      )
      expect(problems.join('\n')).toMatch(/opos_app_global SELECT on order_accounts/)
    })

    it.each([
      ['editions', 'is_active'],
      ['tenants', 'created_at'],
      ['accepted_invitations', 'jti'],
      ['invitations', 'email'],
      // An account's orders are found across tenants by four columns of their attachments alone
      // (docs/specs/0025-account-orders-across-conventions.md).
      ['order_accounts', 'order_id'],
    ])(
      'reports a read of %s.%s, which no cross-tenant query needs, by opos_app_global',
      async (table, column) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`grant select (${column}) on public.${table} to opos_app_global`),
        )
        expect(problems.join('\n')).toMatch(
          new RegExp(`opos_app_global SELECT \\(${column}\\) on ${table}`),
        )
      },
    )

    it('reports a column of accounts readable by opos_app_global', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant select (email) on public.accounts to opos_app_global`),
      )
      expect(problems.join('\n')).toMatch(/opos_app_global SELECT \(email\) on accounts/)
    })

    it('reports a column-level write granted to opos_app_global', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant update (name) on public.tenants to opos_app_global`),
      )
      expect(problems.join('\n')).toMatch(/opos_app_global UPDATE \(name\) on tenants/)
    })

    it.each([
      ['tenant_memberships', 'account_id'],
      ['editions', 'tenant_id'],
      ['edition_memberships', 'tenant_membership_id'],
      ['tenants', 'slug'],
    ])('reports an update of %s.%s granted to opos_app', async (table, column) => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant update (${column}) on public.${table} to opos_app`),
      )
      expect(problems.join('\n')).toMatch(new RegExp(`opos_app UPDATE \\(${column}\\) on ${table}`))
    })

    it('reports a column-level insert opos_app does not need', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant insert (slug, name) on public.tenants to opos_app`),
      )
      expect(problems.join('\n')).toMatch(/opos_app INSERT \(slug\) on tenants/)
    })

    it('reports a column privilege of a Supabase API role', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant select (id) on public.tenants to anon`),
      )
      expect(problems.join('\n')).toMatch(/anon SELECT \(id\) on tenants/)
    })

    it('reports a relation in public owned by a runtime role', async () => {
      const problems = await problemsAfter(
        (sql) =>
          sql.unsafe(`
            create table public.verify_probe (id uuid primary key, tenant_id uuid not null);
            ${isolated('verify_probe')}
            alter table public.verify_probe owner to opos_app;
          `),
        supabaseAdmin,
      )
      expect(problems.join('\n')).toMatch(/owned by a runtime role: verify_probe \(opos_app\)/)
    })

    it('reports a relation in public owned by opos_admin', async () => {
      const problems = await problemsAfter(
        (sql) =>
          sql.unsafe(`
            create table public.verify_probe (id uuid primary key, tenant_id uuid not null);
            ${isolated('verify_probe')}
            alter table public.verify_probe owner to opos_admin;
          `),
        supabaseAdmin,
      )
      expect(problems.join('\n')).toMatch(/owned by a runtime role: verify_probe \(opos_admin\)/)
    })

    it.each(['anon', 'opos_app_global'])(
      'reports a table-level grant on a view to %s',
      async (role) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`
            create view public.verify_probe with (security_invoker = true)
              as select id, tenant_id from public.editions;
            grant select, insert on public.verify_probe to ${role};
          `),
        )
        expect(problems.join('\n')).toMatch(new RegExp(`${role} INSERT on verify_probe`))
      },
    )

    it("reports opos_app updating tenants.suspended_at, which is the admin's alone", async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant update (suspended_at) on public.tenants to opos_app`),
      )
      expect(problems.join('\n')).toMatch(/opos_app UPDATE \(suspended_at\) on tenants/)
    })

    // The tables of the admin application: opos_app and opos_app_global hold nothing on them, a
    // read included, and opos_admin only what its lists name: it writes no admin, changes and
    // removes no entry of the log, and gives an entry neither its time nor its identifier.
    it.each([
      ['opos_app', 'select', 'retired_tenant_slugs'],
      ['opos_app', 'select (slug)', 'retired_tenant_slugs'],
      ['opos_app', 'insert', 'retired_tenant_slugs'],
      ['opos_app_global', 'select (slug)', 'retired_tenant_slugs'],
      ['opos_admin', 'select (slug)', 'retired_tenant_slugs'],
      ['opos_admin', 'delete', 'retired_tenant_slugs'],
      ['opos_app', 'select', 'admins'],
      ['opos_app', 'select (account_id)', 'admins'],
      ['opos_app_global', 'select (account_id)', 'admins'],
      ['opos_admin', 'insert', 'admins'],
      ['opos_admin', 'insert (account_id)', 'admins'],
      ['opos_admin', 'update (granted_at)', 'admins'],
      ['opos_admin', 'delete', 'admins'],
      ['opos_app', 'select', 'admin_actions'],
      ['opos_app', 'insert', 'admin_actions'],
      ['opos_app', 'insert (action)', 'admin_actions'],
      ['opos_app_global', 'select (action)', 'admin_actions'],
      ['opos_admin', 'insert', 'admin_actions'],
      ['opos_admin', 'insert (created_at)', 'admin_actions'],
      ['opos_admin', 'insert (id)', 'admin_actions'],
      ['opos_admin', 'update (action)', 'admin_actions'],
      ['opos_admin', 'delete', 'admin_actions'],
      ['opos_admin', 'select (code_hash)', 'account_recovery_codes'],
      ['opos_admin', 'insert', 'account_recovery_codes'],
      ['opos_admin', 'update (used_at)', 'account_recovery_codes'],
    ])('reports %s holding %s on %s', async (role, privilege, table) => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant ${privilege} on public.${table} to ${role}`),
      )
      const [, name, column] = /^(\w+)(?: \((\w+)\))?$/.exec(privilege)!
      const held = column ? `${name!.toUpperCase()} \\(${column}\\)` : name!.toUpperCase()
      expect(problems.join('\n')).toMatch(new RegExp(`${role} ${held} on ${table}`))
    })

    it.each(['opos_app', 'opos_admin'])(
      'reports a privilege on a sequence in public held by %s',
      async (role) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`
            create sequence public.verify_probe;
            grant usage on sequence public.verify_probe to ${role};
          `),
        )
        expect(problems.join('\n')).toMatch(new RegExp(`${role} USAGE on verify_probe`))
      },
    )

    // opos_admin bypasses RLS, so its privileges are its only limit: what the admin routes do
    // not use is a violation, on a tenant table and on a global one alike.
    it.each([
      [
        'a read of a table',
        'grant select on public.editions to opos_admin',
        /opos_admin SELECT on editions/,
      ],
      ['a write', 'grant insert on public.editions to opos_admin', /opos_admin INSERT on editions/],
      [
        'a delete',
        'grant delete on public.accounts to opos_admin',
        /opos_admin DELETE on accounts/,
      ],
      [
        'a table-level update',
        'grant update on public.tenants to opos_admin',
        /opos_admin UPDATE on tenants/,
      ],
      [
        'a read of a column',
        'grant select (title) on public.program_items to opos_admin',
        /opos_admin SELECT \(title\) on program_items/,
      ],
      [
        'an update of a column',
        'grant update (name) on public.tenants to opos_admin',
        /opos_admin UPDATE \(name\) on tenants/,
      ],
      [
        'an insert of a column',
        'grant insert (name) on public.editions to opos_admin',
        /opos_admin INSERT \(name\) on editions/,
      ],
    ])('reports %s that no admin route needs, held by opos_admin', async (_, grant, report) => {
      const problems = await problemsAfter((sql) => sql.unsafe(grant))
      expect(problems.join('\n')).toMatch(report)
    })

    it.each(['opos_app', 'opos_app_global', 'opos_admin'])(
      'reports %s as a member of another role',
      async (role) => {
        const problems = await problemsAfter(
          (sql) => sql.unsafe(`grant anon to ${role}`),
          supabaseAdmin,
        )
        expect(problems.join('\n')).toMatch(new RegExp(`members of other roles: ${role} in anon`))
      },
    )

    // Postgres 17: MAINTAIN lets a role lock a table in any mode, and vacuum and reindex it.
    it.each(['opos_app', 'opos_app_global', 'opos_admin', 'anon'])(
      'reports MAINTAIN on a table held by %s',
      async (role) => {
        const problems = await problemsAfter((sql) =>
          sql.unsafe(`grant maintain on public.tenants to ${role}`),
        )
        expect(problems.join('\n')).toMatch(new RegExp(`${role} MAINTAIN on tenants`))
      },
    )

    // A member of a runtime role may take it, with what it holds: BYPASSRLS on two of them.
    it.each(['opos_app', 'opos_app_global', 'opos_admin'])(
      'reports another role as a member of %s',
      async (role) => {
        const problems = await problemsAfter(
          (sql) => sql.unsafe(`grant ${role} to authenticator`),
          supabaseAdmin,
        )
        expect(problems.join('\n')).toMatch(
          new RegExp(`Roles that may act as a runtime role: authenticator as ${role}`),
        )
      },
    )

    it('reports opos_app able to bypass RLS', async () => {
      const problems = await problemsAfter((sql) => sql.unsafe(`alter role opos_app bypassrls`))
      expect(problems.join('\n')).toMatch(/opos_app must not bypass RLS/)
    })

    it('reports usage on schema public for a Supabase API role', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`grant usage on schema public to anon`),
      )
      expect(problems.join('\n')).toMatch(/schema public the rules forbid: anon USAGE/)
    })

    it.each([
      [
        'usage on the schema',
        'grant usage on schema auth to opos_app',
        /opos_app USAGE on schema auth/,
      ],
      [
        'create on the schema',
        'grant create on schema auth to opos_app_global',
        /opos_app_global CREATE on schema auth/,
      ],
      [
        'a table',
        'grant select on auth.users to opos_app_global',
        /opos_app_global SELECT on auth\.users/,
      ],
      [
        'a column',
        'grant update (email) on auth.users to opos_app',
        /opos_app UPDATE \(email\) on auth\.users/,
      ],
      [
        'a sequence',
        'grant usage on sequence auth.refresh_tokens_id_seq to opos_app',
        /opos_app USAGE on auth\.refresh_tokens_id_seq/,
      ],
      [
        'a function',
        'grant execute on function auth.uid() to opos_app',
        /opos_app EXECUTE on auth\.uid/,
      ],
      [
        'a table, as opos_admin',
        'grant select on auth.users to opos_admin',
        /opos_admin SELECT on auth\.users/,
      ],
      [
        'a column, as opos_admin',
        'grant select (encrypted_password) on auth.users to opos_admin',
        /opos_admin SELECT \(encrypted_password\) on auth\.users/,
      ],
    ])('reports a runtime role holding %s in auth', async (_, grant, report) => {
      const problems = await problemsAfter((sql) => sql.unsafe(grant), supabaseAdmin)
      expect(problems.join('\n')).toMatch(report)
    })
  })
  describe('traps of a hosted Supabase project', () => {
    it('reports a global table with RLS on and names it', async () => {
      await expectProblem(
        (sql) => sql.unsafe('alter table accounts enable row level security'),
        /Global tables with RLS on: accounts/,
      )
    })

    it('reports RLS on account_recovery_codes, a global table', async () => {
      await expectProblem(
        (sql) => sql.unsafe('alter table account_recovery_codes enable row level security'),
        /Global tables with RLS on: account_recovery_codes/,
      )
    })

    it('reports an event trigger whose function lives in public', async () => {
      await expectProblem(
        installEnsureRls,
        /Event triggers running a function in public: ensure_rls/,
        supabaseAdmin,
      )
    })

    it.each(['opos_app', 'opos_app_global', 'opos_admin'])(
      'reports %s without a limit',
      async (role) => {
        await expectProblem(
          (sql) => sql.unsafe(`alter role ${role} reset statement_timeout`),
          new RegExp(`${role} lacks statement_timeout=15s`),
        )
      },
    )

    it.each(Object.entries(RUNTIME_TIMEOUTS))(
      'reports opos_app with %s set to another value than %s',
      async (setting, value) => {
        await expectProblem(
          (sql) => sql.unsafe(`alter role opos_app set ${setting} = '1min'`),
          new RegExp(`opos_app lacks ${setting}=${value}`),
        )
      },
    )

    const inDatabase = async (sql: postgres.TransactionSql, role: string, value: string) => {
      const [row] = await sql<{ name: string }[]>`select current_database() as name`
      await sql.unsafe(
        `alter role ${role} in database ${row!.name} set statement_timeout = '${value}'`,
      )
    }

    it.each(['opos_app', 'opos_app_global', 'opos_admin'])(
      'reports %s with a per-database override of a limit, which beats the role setting',
      async (role) => {
        await expectProblem(
          (sql) => inDatabase(sql, role, '0'),
          new RegExp(`${role} has statement_timeout=0 in database \\w+, not 15s`),
          supabaseAdmin,
        )
      },
    )

    it('accepts a per-database setting equal to the limit', async () => {
      const problems = await problemsAfter(
        (sql) => inDatabase(sql, 'opos_app', '15s'),
        supabaseAdmin,
      )
      expect(problems).toEqual([])
    })

    it.each([
      ['opos_app', 'createrole', 'CREATEROLE'],
      ['opos_app', 'createdb', 'CREATEDB'],
      ['opos_app_global', 'replication', 'REPLICATION'],
      ['opos_app_global', 'createdb', 'CREATEDB'],
      ['opos_admin', 'createrole', 'CREATEROLE'],
      ['opos_admin', 'replication', 'REPLICATION'],
    ])('reports %s holding %s', async (role, attribute, label) => {
      await expectProblem(
        (sql) => sql.unsafe(`alter role ${role} ${attribute}`),
        new RegExp(`attributes they must not hold: .*${role} \\(.*${label}`),
      )
    })

    it.each(['opos_app', 'opos_app_global', 'opos_admin'])(
      'reports %s holding SUPERUSER',
      async (role) => {
        await expectProblem(
          (sql) => sql.unsafe(`alter role ${role} superuser`),
          new RegExp(`attributes they must not hold: .*${role} \\(.*SUPERUSER`),
          supabaseAdmin,
        )
      },
    )

    it.each(['opos_app', 'opos_app_global', 'opos_admin'])(
      'reports CREATE on schema public held by %s',
      async (role) => {
        await expectProblem(
          (sql) => sql.unsafe(`grant create on schema public to ${role}`),
          new RegExp(`schema public the rules forbid: ${role} CREATE`),
        )
      },
    )

    it.each([
      'opos_on_auth_user_created',
      'opos_on_auth_user_email_updated',
      'opos_on_auth_user_email_confirmed',
    ])('reports a missing %s on auth.users', async (trigger) => {
      await expectProblem(
        (sql) => sql.unsafe(`drop trigger ${trigger} on auth.users`),
        new RegExp(`auth\\.users lacks ${trigger}`),
        supabaseAdmin,
      )
    })

    it('reports a missing opos_on_auth_mfa_factor_changed on auth.mfa_factors', async () => {
      await expectProblem(
        (sql) => sql.unsafe('drop trigger opos_on_auth_mfa_factor_changed on auth.mfa_factors'),
        /auth\.mfa_factors lacks opos_on_auth_mfa_factor_changed/,
        supabaseAdmin,
      )
    })

    it('reports opos_on_auth_mfa_factor_changed disabled', async () => {
      await expectProblem(
        (sql) =>
          sql.unsafe(
            'alter table auth.mfa_factors disable trigger opos_on_auth_mfa_factor_changed',
          ),
        /auth\.mfa_factors lacks opos_on_auth_mfa_factor_changed/,
        supabaseAdmin,
      )
    })

    it('reports opos_on_auth_mfa_factor_changed recreated with other events', async () => {
      await expectProblem(
        (sql) =>
          sql.unsafe(`
            drop trigger opos_on_auth_mfa_factor_changed on auth.mfa_factors;
            create trigger opos_on_auth_mfa_factor_changed after insert on auth.mfa_factors
              for each row execute function public.opos_handle_mfa_factor_change();
          `),
        /auth\.mfa_factors\.opos_on_auth_mfa_factor_changed differs from its definition/,
        supabaseAdmin,
      )
    })

    it('reports a required trigger that is disabled', async () => {
      await expectProblem(
        (sql) => sql.unsafe('alter table auth.users disable trigger opos_on_auth_user_created'),
        /auth\.users lacks opos_on_auth_user_created/,
        supabaseAdmin,
      )
    })

    it('reports a required trigger recreated with other events', async () => {
      await expectProblem(
        (sql) =>
          sql.unsafe(`
            drop trigger opos_on_auth_user_email_updated on auth.users;
            create trigger opos_on_auth_user_email_updated before delete on auth.users
              for each row execute function public.handle_auth_user_email_updated();
          `),
        /auth\.users\.opos_on_auth_user_email_updated differs from its definition/,
        supabaseAdmin,
      )
    })

    it('reports a required trigger recreated to call another function', async () => {
      await expectProblem(
        (sql) =>
          sql.unsafe(`
            drop trigger opos_on_auth_user_email_updated on auth.users;
            create trigger opos_on_auth_user_email_updated
              after update of email on auth.users
              for each row when (old.email is distinct from new.email)
              execute function public.handle_auth_user_created();
          `),
        /auth\.users\.opos_on_auth_user_email_updated differs from its definition/,
        supabaseAdmin,
      )
    })

    it('accepts the required triggers through any role and search_path', async () => {
      for (const as of [migrator, supabaseAdmin]) {
        const problems = await problemsAfter(
          (sql) => sql.unsafe(`set local search_path = pg_catalog`),
          as,
        )
        expect(problems).toEqual([])
      }
    })

    it.each([
      ['users', 'opos_extra'],
      ['refresh_tokens', 'someone_elses'],
      ['mfa_factors', 'opos_extra'],
    ])('reports a trigger on auth.%s outside the required list', async (table, trigger) => {
      await expectProblem(
        (sql) =>
          sql.unsafe(`
            create function public.verify_probe_fn() returns trigger language plpgsql
              set search_path = '' as 'begin return new; end';
            create trigger ${trigger} after update on auth.${table}
              for each row execute function public.verify_probe_fn();
          `),
        new RegExp(
          `Triggers in the auth schema outside the required list: .*auth\\.${table}\\.${trigger}`,
        ),
        supabaseAdmin,
      )
    })

    it('reports any function in public a forbidden role may execute, definer or not', async () => {
      await expectProblem(
        (sql) =>
          sql.unsafe(`
            create function public.t_any() returns int language sql as 'select 1';
            grant execute on function public.t_any() to anon
          `),
        /executable by anon: t_any/,
      )
    })

    it('reports a function in public that every role may execute through PUBLIC', async () => {
      await expectProblem(
        (sql) =>
          sql.unsafe(`
            create function public.t_any() returns int language sql as 'select 1';
            grant execute on function public.t_any() to public
          `),
        /executable by anon, authenticated, service_role: t_any/,
      )
    })

    it('accepts a function in public that only the runtime roles may execute', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`
          create function public.t_any() returns int language sql as 'select 1';
          revoke execute on function public.t_any() from public;
          grant execute on function public.t_any() to opos_app, opos_app_global;
        `),
      )
      expect(problems).toEqual([])
    })

    it('reports a definer function once for each role that may execute it', async () => {
      const problems = await problemsAfter((sql) =>
        sql.unsafe(`
          create function public.t_any() returns int language sql security definer
            set search_path = '' as 'select 1';
          grant execute on function public.t_any() to anon;
          revoke execute on function public.t_any() from public;
          grant execute on function public.t_any() to anon;
        `),
      )
      expect(problems.filter((problem) => problem.includes('t_any'))).toEqual([
        'Security definer function executable by anon: t_any',
      ])
    })
  })
})
