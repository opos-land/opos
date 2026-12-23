import type postgres from 'postgres'
import { RUNTIME_TIMEOUTS } from './client'

/**
 * The tenant_isolation condition as Postgres deparses it, for both USING and
 * WITH CHECK; `tenants` compares its own `id`, every other covered table its `tenant_id`.
 */
const isolation = (column: string) =>
  `(${column} = ( SELECT (current_setting('app.tenant_id'::text))::uuid AS current_setting))`

/**
 * The columns opos_app_global reads: what the allowed cross-tenant queries select, and
 * nothing else. A query that needs another column adds it here in the PR of its migration.
 */
export const globalReads = [
  'tenants.id',
  'tenants.slug',
  'tenants.name',
  'tenants.default_locale',
  'tenants.timezone',
  'tenants.suspended_at',
  'tenant_memberships.id',
  'tenant_memberships.tenant_id',
  'tenant_memberships.account_id',
  'tenant_memberships.role',
  'tenant_memberships.settings_access',
  'tenant_memberships.branding_access',
  'tenant_memberships.shop_config_access',
  'tenant_memberships.expires_at',
  'editions.id',
  'editions.slug',
  'editions.starts_at',
  'editions.ends_at',
  'editions.tenant_id',
  'editions.name',
  'editions.is_published',
  'editions.venue_city',
  'editions.venue_latitude',
  'editions.venue_longitude',
  'edition_memberships.tenant_membership_id',
  'edition_memberships.edition_id',
  'edition_memberships.program_access',
  'edition_memberships.website_content_access',
  'edition_memberships.edition_page_access',
  'edition_memberships.tickets_access',
  'program_items.id',
  'program_items.edition_id',
  'program_items.title',
  'program_items.starts_at',
  'program_items.ends_at',
  'program_item_likes.account_id',
  'program_item_likes.program_item_id',
  'uploaded_files.id',
  'uploaded_files.tenant_id',
  'uploaded_files.kind',
  'uploaded_files.created_at',
  'uploaded_files.width',
  'uploaded_files.height',
  'tenant_logos.tenant_id',
  'tenant_logos.file_id',
  'edition_document_versions.file_id',
  'merchandise_item_pictures.file_id',
  'merchandise_size_charts.file_id',
  'add_on_pictures.file_id',
  'partner_logos.file_id',
  'tenant_link_preview_images.file_id',
  'edition_link_preview_images.file_id',
  'payment_attempts.id',
  'payment_attempts.tenant_id',
  'payment_attempts.provider',
  'payment_attempts.order_id',
  'payment_attempts.confirmed_at',
  'payment_attempts.rechecked_at',
  'orders.id',
  'orders.tenant_id',
  'orders.status',
  'orders.hold_ends_at',
  'order_emails.id',
  'order_emails.tenant_id',
  'order_emails.sent_at',
  'order_emails.next_attempt_at',
  'order_emails.withdrawn_at',
  // The job that clears the invitations expired for long: never the address one was sent to.
  'invitations.id',
  'invitations.tenant_id',
  'invitations.valid_until',
  'scanner_devices.id',
  'scanner_devices.tenant_id',
  'scanner_devices.pairing_code_hash',
  'scanner_devices.token_hash',
  'order_links.tenant_id',
  'order_links.token_hash',
  // A verification link is found across tenants by the hash of its token, as an order link is.
  'shop_verification_links.tenant_id',
  'shop_verification_links.token_hash',
  // The editions of an account's orders, bound by the session's account; nothing of the orders.
  'order_accounts.account_id',
  'order_accounts.tenant_id',
  'order_accounts.edition_id',
  'order_accounts.created_at',
  'edition_shops.tenant_id',
  'edition_shops.edition_id',
  'edition_shops.reminder_days_before',
  'edition_shops.reminder_sent_at',
  // Where a coming edition's ticket sales stand, on the list of editions: the one cross-tenant
  // read of what a tenant sells and of what its orders hold. Only what the state of a ticket type
  // in the shop's offer depends on; never widened, and no pattern for another read
  // (docs/ARCHITECTURE.md, Tenant isolation).
  'edition_shops.opened_at',
  'ticket_types.id',
  'ticket_types.tenant_id',
  'ticket_types.edition_id',
  'ticket_types.capacity',
  'ticket_types.sale_starts_at',
  'ticket_types.sale_ends_at',
  'ticket_types.shown_outside_sale_window',
  'ticket_types.hidden_at',
  'ticket_type_price_tiers.tenant_id',
  'ticket_type_price_tiers.ticket_type_id',
  'ticket_type_price_tiers.amount_minor',
  'ticket_type_price_tiers.starts_at',
  'ticket_type_price_tiers.ends_at',
  'order_lines.tenant_id',
  'order_lines.order_id',
  'order_lines.ticket_type_id',
  'order_lines.quantity',
  'orders.holds',
  'account_files.id',
  'account_files.account_id',
  'account_files.kind',
  'account_files.created_at',
  // A published profile, read by anyone: the public name, what the profile holds and the pointer
  // at the avatar. Never the first or the last name, an email address or what a takedown says.
  'accounts.id',
  'accounts.public_name',
  'account_profiles.account_id',
  'account_profiles.public_id',
  'account_profiles.published_at',
  'account_profiles.description',
  'account_profiles.pronouns',
  'account_profiles.city',
  'account_profiles.links',
  'account_profiles.interests',
  'account_avatars.account_id',
  'account_avatars.file_id',
]

/**
 * What opos_admin holds, and nothing else: it bypasses RLS, so its privileges are its only limit.
 * The columns it reads, the tables it inserts into and deletes from, the columns it inserts where
 * the database gives the others, and the columns it updates; an admin route that needs more adds
 * it here in the PR of its migration.
 */
export const adminReads = [
  'tenants.id',
  'tenants.slug',
  'tenants.name',
  'tenants.default_locale',
  'tenants.timezone',
  'tenants.suspended_at',
  'tenants.created_at',
  'tenant_memberships.id',
  'tenant_memberships.tenant_id',
  'tenant_memberships.account_id',
  'tenant_memberships.role',
  'accounts.id',
  'accounts.email',
  'accounts.first_name',
  'accounts.last_name',
  'accounts.public_name',
  'accounts.email_confirmed_at',
  'accounts.locale',
  'accounts.mfa_enabled_at',
  'accounts.created_at',
  'account_recovery_codes.account_id',
  'account_recovery_codes.used_at',
  'admins.account_id',
  'admins.granted_at',
  'admins.mfa_enabled_at',
  'admin_actions.id',
  'admin_actions.action',
  'admin_actions.admin_account_id',
  'admin_actions.subject_tenant_id',
  'admin_actions.tenant_slug',
  'admin_actions.subject_account_id',
  'admin_actions.created_at',
  'account_profiles.account_id',
  'account_profiles.public_id',
  'account_profiles.published_at',
  'account_profiles.taken_down_at',
  'account_profiles.taken_down_reason',
  'account_profiles.taken_down_note',
  'account_profiles.taken_down_after_report',
  'account_profiles.review_requested_at',
  'account_profiles.description',
  'account_profiles.pronouns',
  'account_profiles.city',
  'account_profiles.links',
  'account_profiles.interests',
  'account_profiles.created_at',
  'account_profiles.updated_at',
  'account_avatars.account_id',
  'account_avatars.file_id',
  'account_avatars.created_at',
  'profile_reports.id',
  'profile_reports.account_id',
  'profile_reports.reason',
  'profile_reports.note',
  'profile_reports.email',
  'profile_reports.locale',
  'profile_reports.created_at',
  'profile_reports.closed_at',
  // The statistics of the platform count these: no name of an edition, nothing a shop is set up
  // with, and nothing a tenant sells
  // (docs/adr/0204-let-the-admin-count-editions-shops-and-files-across-tenants-and-never-orders.md).
  'editions.id',
  'editions.tenant_id',
  'editions.starts_at',
  'editions.ends_at',
  'editions.is_published',
  'edition_shops.tenant_id',
  'edition_shops.edition_id',
  'edition_shops.opened_at',
  'uploaded_files.tenant_id',
  'uploaded_files.size',
]
export const adminWrites = [
  'tenants INSERT',
  'tenants DELETE',
  'tenant_memberships INSERT',
  'account_recovery_codes DELETE',
  // A takedown removes the profile's avatar.
  'account_avatars DELETE',
]
/** An entry of the log takes its identifier and its time from the database, never from the role. */
export const adminInserts = [
  'admin_actions.action',
  'admin_actions.admin_account_id',
  'admin_actions.subject_tenant_id',
  'admin_actions.tenant_slug',
  'admin_actions.subject_account_id',
]
export const adminUpdates = [
  'tenants.slug',
  'tenants.suspended_at',
  // Clearing an account's public name; never its first or last name.
  'accounts.public_name',
  // Taking a profile down and restoring it; never what a profile says.
  'account_profiles.published_at',
  'account_profiles.taken_down_at',
  'account_profiles.taken_down_reason',
  'account_profiles.taken_down_note',
  'account_profiles.taken_down_after_report',
  'account_profiles.review_requested_at',
  'profile_reports.closed_at',
]

/**
 * The tables of the admin application. opos_app and opos_app_global hold nothing on them, a read
 * included; opos_admin holds what its lists name.
 */
const adminTables = ['admins', 'admin_actions', 'retired_tenant_slugs']

/** The public tables outside tenant isolation. */
const globalTables = [
  'accounts',
  'account_recovery_codes',
  'account_files',
  'account_profiles',
  'account_avatars',
  'profile_reports',
  ...adminTables,
]

/**
 * The columns opos_app inserts where the database or another role gives the others, so the role
 * holds no insert on the whole table: a profile takes its public identifier from the database and
 * what a takedown sets from the admin, and a report its identifier and its times.
 */
export const appInserts = [
  'account_profiles.account_id',
  'account_profiles.description',
  'account_profiles.pronouns',
  'account_profiles.city',
  'account_profiles.links',
  'account_profiles.interests',
  'account_profiles.published_at',
  'profile_reports.account_id',
  'profile_reports.reason',
  'profile_reports.note',
  'profile_reports.email',
  'profile_reports.locale',
]

/**
 * The tables opos_app reads by column alone, and the columns it reads there. Of a report of a
 * profile the API reads which profile it is of and whether it is closed, to count the open ones
 * and to remove an old one, and nothing a report says.
 */
const appColumnReadTables = ['profile_reports']
export const appColumnReads = ['profile_reports.account_id', 'profile_reports.closed_at']

/**
 * The triggers OPOS attaches to the tables of the auth schema: table, then trigger,
 * then its definition as `pg_get_triggerdef` deparses it with the schema of the function left out.
 * Each must exist, be enabled and match; a trigger on an auth table outside this structure is a
 * violation. A trigger the API starts relying on joins it in the PR of its migration.
 */
const authTriggers: Record<string, Record<string, string>> = {
  users: {
    opos_on_auth_user_created:
      'CREATE TRIGGER opos_on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_auth_user_created()',
    opos_on_auth_user_email_updated:
      'CREATE TRIGGER opos_on_auth_user_email_updated AFTER UPDATE OF email ON auth.users FOR EACH ROW WHEN (((old.email)::text IS DISTINCT FROM (new.email)::text)) EXECUTE FUNCTION handle_auth_user_email_updated()',
    opos_on_auth_user_email_confirmed:
      'CREATE TRIGGER opos_on_auth_user_email_confirmed AFTER UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW WHEN ((old.email_confirmed_at IS DISTINCT FROM new.email_confirmed_at)) EXECUTE FUNCTION handle_auth_user_email_confirmed()',
  },
  mfa_factors: {
    opos_on_auth_mfa_factor_changed:
      'CREATE TRIGGER opos_on_auth_mfa_factor_changed AFTER INSERT OR DELETE OR UPDATE OF status ON auth.mfa_factors FOR EACH ROW EXECUTE FUNCTION opos_handle_mfa_factor_change()',
  },
}

/**
 * The columns opos_app updates: never `id` or `tenant_id`, and never a column that points a row
 * at an account or another row, but for the three exceptions named below, each with a record of
 * its own: the variant of an order's line, the scanner that marked a line handed out and the org
 * a scanner answers to. A
 * column the API starts changing joins this list in the PR of the migration that grants it.
 */
const appUpdates = [
  'account_recovery_codes.used_at',
  'accounts.first_name',
  'accounts.last_name',
  'accounts.public_name',
  'accounts.locale',
  'accounts.theme',
  'account_profiles.description',
  'account_profiles.pronouns',
  'account_profiles.city',
  'account_profiles.links',
  'account_profiles.interests',
  'account_profiles.published_at',
  'account_profiles.review_requested_at',
  'tenants.name',
  'tenants.default_locale',
  'tenants.timezone',
  'tenants.link_preview_description',
  'tenant_memberships.role',
  'tenant_memberships.settings_access',
  'tenant_memberships.branding_access',
  'tenant_memberships.shop_config_access',
  'tenant_memberships.expires_at',
  'editions.slug',
  'editions.name',
  'editions.starts_at',
  'editions.ends_at',
  'editions.is_active',
  'editions.is_published',
  'editions.venue_name',
  'editions.venue_address',
  'editions.venue_city',
  'editions.venue_latitude',
  'editions.venue_longitude',
  'editions.venue_note',
  'editions.link_preview_description',
  'edition_memberships.program_access',
  'edition_memberships.website_content_access',
  'edition_memberships.edition_page_access',
  'edition_memberships.tickets_access',
  'program_items.title',
  'program_items.description',
  'program_items.starts_at',
  'program_items.ends_at',
  'shop_sellers.seller_name',
  'shop_sellers.seller_address',
  'shop_sellers.seller_registration_number',
  'shop_sellers.contact_email',
  'payment_provider_accounts.activation_confirmed_at',
  'edition_shops.opened_at',
  'edition_documents.title',
  'edition_documents.hidden_at',
  'edition_consents.text',
  'edition_consents.is_required',
  'edition_consents.position',
  'edition_consents.hidden_at',
  'edition_shops.teen_from_age',
  'edition_shops.adult_from_age',
  'edition_shops.senior_from_age',
  'edition_shops.guardian_consent_form_url',
  'edition_shops.merch_preorder_deadline',
  'edition_shops.merch_only_enabled',
  'edition_shops.sales_closed_message',
  'edition_shops.pickup_information',
  'edition_shops.reminder_days_before',
  'edition_shops.opening_hours',
  'edition_shops.reminder_sent_at',
  'edition_shops.testing_since',
  'edition_shops.link_preview_description',
  'ticket_types.name',
  'ticket_types.short_description',
  'ticket_types.long_description',
  'ticket_types.notice',
  'ticket_types.notice_kind',
  'ticket_types.capacity',
  'ticket_types.sale_starts_at',
  'ticket_types.sale_ends_at',
  'ticket_types.allows_child',
  'ticket_types.allows_teen',
  'ticket_types.allows_adult',
  'ticket_types.allows_senior',
  'ticket_types.discounts_excluded',
  'ticket_types.shown_outside_sale_window',
  'ticket_types.position',
  'ticket_types.hidden_at',
  'add_ons.name',
  'add_ons.description',
  'add_ons.amount_minor',
  'add_ons.kind',
  'add_ons.capacity',
  'add_ons.places_left_threshold',
  'add_ons.position',
  'add_ons.hidden_at',
  'merchandise_items.name',
  'merchandise_items.description',
  'merchandise_items.amount_minor',
  'merchandise_items.per_order_limit',
  'merchandise_items.pictures_illustrative',
  'merchandise_items.position',
  'merchandise_items.hidden_at',
  'merchandise_option_axes.name',
  'merchandise_option_axes.position',
  'merchandise_option_values.label',
  'merchandise_option_values.position',
  'merchandise_variants.stock',
  'merchandise_variants.hidden_at',
  'merchandise_item_pictures.position',
  'edition_custom_fields.label',
  'edition_custom_fields.is_required',
  'edition_custom_fields.position',
  'edition_custom_fields.hidden_at',
  'edition_age_bands.blocked',
  'edition_age_bands.message',
  'partner_sections.name',
  'partner_sections.position',
  'partners.name',
  'partners.url',
  'partners.description',
  'partners.size',
  'partners.position',
  'partners.hidden_at',
  'edition_questions.question',
  'edition_questions.answer',
  'edition_questions.position',
  'edition_questions.hidden_at',
  'edition_travel_options.kind',
  'edition_travel_options.name',
  'edition_travel_options.lines',
  'edition_travel_options.walk_minutes',
  'edition_travel_options.description',
  'edition_travel_options.latitude',
  'edition_travel_options.longitude',
  'edition_travel_options.position',
  'edition_spots.kind',
  'edition_spots.name',
  'edition_spots.description',
  'edition_spots.opening_hours',
  'edition_spots.latitude',
  'edition_spots.longitude',
  'edition_spots.position',
  'orders.status',
  'orders.holds',
  'orders.hold_ends_at',
  'orders.paid_at',
  'orders.result_token_hash',
  'orders.holder_name',
  'orders.email',
  'orders.review_cause',
  'orders.canceled_at',
  'orders.cancel_reason',
  'orders.declined_at',
  'orders.decline_reason',
  'order_lines.handed_out_at',
  // The two pointers of an order's line changed in place, each kept within the line's edition
  // and tenant by the line's constraints: the scanner that marked it handed out, and its
  // variant, within the item it names.
  'order_lines.handed_out_by',
  'order_lines.merchandise_variant_id',
  'order_qr_codes.replaced_at',
  'order_links.ended_at',
  'shop_verification_links.ended_at',
  'discount_codes.code',
  'discount_codes.kind',
  'discount_codes.percent',
  'discount_codes.amount_minor',
  'discount_codes.usage_limit',
  'discount_codes.valid_from',
  'discount_codes.valid_until',
  'discount_codes.ended_at',
  'scanner_devices.pairing_code_hash',
  'scanner_devices.pairing_expires_at',
  'scanner_devices.paired_at',
  'scanner_devices.token_hash',
  'scanner_devices.last_used_at',
  'scanner_devices.revoked_at',
  // The org a scanner answers to, handed to the one who gives it a new pairing code and kept
  // within its tenant by the scanner's constraints.
  'scanner_devices.enabled_by_membership_id',
  'payment_attempts.status',
  'payment_attempts.paid_amount_minor',
  'payment_attempts.paid_at',
  'payment_attempts.confirmed_at',
  'payment_attempts.money_with',
  'payment_attempts.provider_reference',
  'payment_attempts.failure_reason',
  'payment_attempts.failure_code',
  'payment_attempts.failure_message',
  'payment_attempts.information',
  'payment_attempts.rechecked_at',
  // The payment that sent its order to review, marked in the transaction that sends it there.
  'payment_attempts.sent_to_review',
  'fake_provider_attempts.payment',
  'fake_provider_attempts.refused_at',
  'order_emails.sent_at',
  'order_emails.failed_attempts',
  'order_emails.next_attempt_at',
  'order_emails.withdrawn_at',
  'order_emails.subject',
  'order_emails.body',
]

/**
 * Checks the database against the tenant isolation rules and returns every violation;
 * an empty list means the rules hold. Reads the catalog only, so it runs in any transaction.
 */
export async function verifyDatabase(sql: postgres.TransactionSql): Promise<string[]> {
  const problems: string[] = []

  // Covered tables: tenants and every public table with a tenant_id column.
  const covered = await sql<{ relname: string; secured: boolean }[]>`
    select c.relname, c.relrowsecurity and c.relforcerowsecurity as secured
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and (c.relname = 'tenants' or exists (
        select 1 from pg_attribute a
        where a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped
      ))
    order by c.relname
  `
  const unsecured = covered.filter((table) => !table.secured)
  if (unsecured.length > 0) {
    problems.push(
      `Tables without enabled and forced RLS: ${unsecured.map((r) => r.relname).join(', ')}`,
    )
  }

  // A public table is either covered or one of the global tables; a tenant table
  // keyed only through another row (an edition_id, an order_id) would escape every check above.
  const uncovered = await sql<{ relname: string }[]>`
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and not c.relname = any(${[...covered.map((table) => table.relname), ...globalTables]})
    order by 1
  `
  if (uncovered.length > 0) {
    problems.push(
      `Public tables that are neither tenant tables nor global: ${uncovered.map((r) => r.relname).join(', ')}`,
    )
  }

  // RLS never applies to a view on its own: one that runs as its owner, postgres with BYPASSRLS,
  // reads every tenant. A materialized view cannot carry RLS at all.
  const views = await sql<{ relname: string; relkind: string }[]>`
    select c.relname, c.relkind
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and (c.relkind = 'm' or (c.relkind = 'v'
        and not exists (
          -- Postgres stores the value as written and reads it as a boolean: on, t, TRU, yes, 1.
          select 1 from unnest(c.reloptions) o
          where split_part(o, '=', 1) = 'security_invoker' and split_part(o, '=', 2)::boolean
        )))
    order by 1
  `
  const definerViews = views.filter((view) => view.relkind === 'v')
  if (definerViews.length > 0) {
    problems.push(
      `Views in public without security_invoker: ${definerViews.map((r) => r.relname).join(', ')}`,
    )
  }
  const materialized = views.filter((view) => view.relkind === 'm')
  if (materialized.length > 0) {
    problems.push(`Materialized views in public: ${materialized.map((r) => r.relname).join(', ')}`)
  }

  const policies = await sql<
    {
      table: string
      name: string
      command: string
      permissive: boolean
      forPublic: boolean
      roles: string[]
      using: string | null
      withCheck: string | null
    }[]
  >`
    select c.relname as table, p.polname as name, p.polcmd as command,
      p.polpermissive as permissive, p.polroles = '{0}' as "forPublic",
      p.polroles::regrole[]::text[] as roles,
      pg_get_expr(p.polqual, p.polrelid) as using,
      pg_get_expr(p.polwithcheck, p.polrelid) as "withCheck"
    from pg_policy p
    join pg_class c on c.oid = p.polrelid
    where c.relname = any(${covered.map((table) => table.relname)})
      and c.relnamespace = 'public'::regnamespace
    order by 1, 2
  `
  for (const { relname } of covered) {
    const expected = isolation(relname === 'tenants' ? 'id' : 'tenant_id')
    const policy = policies.find((p) => p.table === relname && p.name === 'tenant_isolation')
    if (!policy) {
      problems.push(`${relname} has no tenant_isolation policy`)
    } else if (
      policy.command !== '*' ||
      !policy.permissive ||
      !policy.forPublic ||
      policy.using !== expected ||
      policy.withCheck !== expected
    ) {
      problems.push(
        `${relname}.tenant_isolation must be a permissive policy for all commands and roles with USING and WITH CHECK ${expected}; found ${policy.command} ${policy.permissive ? 'permissive' : 'restrictive'} USING ${policy.using} WITH CHECK ${policy.withCheck}`,
      )
    }
  }
  // The application role deletes an order only while it is a test order, and a QR code only
  // while it carries test orders alone (docs/adr/0138-delete-a-shops-test-orders-when-its-testing-ends.md):
  // a restrictive policy for DELETE binds each delete its privilege allows.
  // Its condition is pinned as Postgres deparses it, its spacing and schema aside, and its role.
  for (const [table, name, using] of [
    ['orders', 'test_orders_alone', 'test'],
    [
      'order_qr_codes',
      'codes_of_test_orders_alone',
      '((EXISTS ( SELECT 1 FROM (order_qr_code_orders l JOIN orders o ON ((o.id = l.order_id))) ' +
        'WHERE ((l.qr_code_id = order_qr_codes.id) AND o.test))) AND (NOT (EXISTS ( SELECT 1 ' +
        'FROM (order_qr_code_orders l JOIN orders o ON ((o.id = l.order_id))) ' +
        'WHERE ((l.qr_code_id = order_qr_codes.id) AND (NOT o.test))))))',
    ],
  ] as const) {
    const policy = policies.find((p) => p.table === table && p.name === name)
    if (
      !policy ||
      policy.permissive ||
      policy.command !== 'd' ||
      policy.roles.join(',') !== 'opos_app' ||
      policy.using?.replace(/\s+/g, ' ').replaceAll('public.', '') !== using
    ) {
      problems.push(`${table} has no restrictive policy ${name} for DELETE`)
    }
  }
  // Permissive policies are OR-ed together, so any other one widens what tenant_isolation lets through.
  const extra = policies.filter((p) => p.permissive && p.name !== 'tenant_isolation')
  if (extra.length > 0) {
    problems.push(
      `Permissive policies besides tenant_isolation: ${extra.map((p) => `${p.table}.${p.name}`).join(', ')}`,
    )
  }

  // Runtime privileges. has_table_privilege counts table-level grants only, so the
  // column-level updates opos_app holds pass. opos_app inserts and deletes only where the API
  // creates and removes rows: a write the API starts doing joins this list with its migration.
  // opos_admin reads by column alone, so a table-level read of its own is a violation.
  const appWrites = [
    ['account_recovery_codes', 'INSERT'],
    ['account_recovery_codes', 'DELETE'],
    ['tenant_memberships', 'INSERT'],
    ['tenant_memberships', 'DELETE'],
    ['editions', 'INSERT'],
    ['editions', 'DELETE'],
    ['edition_memberships', 'INSERT'],
    ['edition_memberships', 'DELETE'],
    ['accepted_invitations', 'INSERT'],
    ['invitations', 'INSERT'],
    ['invitations', 'DELETE'],
    // An access goes by the cascade of its invitation or of its edition alone.
    ['invitation_editions', 'INSERT'],
    ['program_items', 'INSERT'],
    ['program_items', 'DELETE'],
    ['program_item_speakers', 'INSERT'],
    ['program_item_speakers', 'DELETE'],
    ['program_item_likes', 'INSERT'],
    ['program_item_likes', 'DELETE'],
    ['uploaded_files', 'INSERT'],
    ['uploaded_files', 'DELETE'],
    ['tenant_logos', 'INSERT'],
    ['tenant_logos', 'DELETE'],
    ['shop_sellers', 'INSERT'],
    ['payment_provider_accounts', 'INSERT'],
    ['payment_provider_accounts', 'DELETE'],
    ['edition_shops', 'INSERT'],
    ['edition_documents', 'INSERT'],
    ['edition_documents', 'DELETE'],
    ['edition_document_versions', 'INSERT'],
    ['edition_consents', 'INSERT'],
    ['edition_consents', 'DELETE'],
    ['ticket_types', 'INSERT'],
    ['ticket_types', 'DELETE'],
    ['ticket_type_price_tiers', 'INSERT'],
    ['ticket_type_price_tiers', 'DELETE'],
    ['ticket_type_supporter_prices', 'INSERT'],
    ['ticket_type_supporter_prices', 'DELETE'],
    ['ticket_type_perks', 'INSERT'],
    ['ticket_type_perks', 'DELETE'],
    ['add_ons', 'INSERT'],
    ['add_ons', 'DELETE'],
    ['ticket_type_add_ons', 'INSERT'],
    ['ticket_type_add_ons', 'DELETE'],
    ['merchandise_items', 'INSERT'],
    ['merchandise_items', 'DELETE'],
    ['ticket_type_merchandise_items', 'INSERT'],
    ['ticket_type_merchandise_items', 'DELETE'],
    ['merchandise_option_axes', 'INSERT'],
    ['merchandise_option_axes', 'DELETE'],
    ['merchandise_option_values', 'INSERT'],
    ['merchandise_option_values', 'DELETE'],
    ['merchandise_variants', 'INSERT'],
    ['merchandise_variants', 'DELETE'],
    ['merchandise_variant_values', 'INSERT'],
    ['merchandise_item_pictures', 'INSERT'],
    ['merchandise_item_pictures', 'DELETE'],
    ['merchandise_size_charts', 'INSERT'],
    ['merchandise_size_charts', 'DELETE'],
    ['add_on_pictures', 'INSERT'],
    ['add_on_pictures', 'DELETE'],
    ['edition_custom_fields', 'INSERT'],
    ['edition_custom_fields', 'DELETE'],
    ['orders', 'INSERT'],
    ['order_lines', 'INSERT'],
    ['order_custom_field_answers', 'INSERT'],
    ['order_consents', 'INSERT'],
    ['order_accounts', 'INSERT'],
    ['order_qr_codes', 'INSERT'],
    ['order_qr_code_orders', 'INSERT'],
    ['order_qr_code_orders', 'DELETE'],
    // A test order goes with its QR code when its shop's test ends (docs/adr/0138).
    ['orders', 'DELETE'],
    ['order_qr_codes', 'DELETE'],
    ['payment_attempts', 'INSERT'],
    ['fake_provider_attempts', 'INSERT'],
    ['order_emails', 'INSERT'],
    ['order_links', 'INSERT'],
    ['shop_verification_links', 'INSERT'],
    ['scanner_devices', 'INSERT'],
    ['discount_codes', 'INSERT'],
    ['discount_codes', 'DELETE'],
    ['discount_code_ticket_types', 'INSERT'],
    ['discount_code_ticket_types', 'DELETE'],
    ['discount_code_add_ons', 'INSERT'],
    ['discount_code_add_ons', 'DELETE'],
    ['discount_code_merchandise_items', 'INSERT'],
    ['discount_code_merchandise_items', 'DELETE'],
    ['partner_sections', 'INSERT'],
    ['partner_sections', 'DELETE'],
    ['partners', 'INSERT'],
    ['partners', 'DELETE'],
    ['partner_logos', 'INSERT'],
    ['partner_logos', 'DELETE'],
    ['tenant_link_preview_images', 'INSERT'],
    ['tenant_link_preview_images', 'DELETE'],
    ['edition_link_preview_images', 'INSERT'],
    ['edition_link_preview_images', 'DELETE'],
    ['edition_age_bands', 'INSERT'],
    ['edition_age_bands', 'DELETE'],
    ['edition_questions', 'INSERT'],
    ['edition_questions', 'DELETE'],
    ['edition_travel_options', 'INSERT'],
    ['edition_travel_options', 'DELETE'],
    ['edition_spots', 'INSERT'],
    ['edition_spots', 'DELETE'],
    ['account_files', 'INSERT'],
    ['account_files', 'DELETE'],
    ['account_avatars', 'INSERT'],
    ['account_avatars', 'DELETE'],
    ['profile_reports', 'DELETE'],
  ].map((pair) => pair.join(' '))
  const overGranted = await sql<{ role: string; table: string; privilege: string }[]>`
    select r.role, c.relname as table, p.privilege
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    cross join (values ('opos_app'), ('opos_app_global'), ('opos_admin'), ('anon'), ('authenticated'), ('service_role')) r(role)
    cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) p(privilege)
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
      and has_table_privilege(r.role, c.oid, p.privilege)
      and (
        r.role = 'opos_app_global'
        or (r.role = 'opos_app'
          and p.privilege in ('UPDATE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'))
        or (r.role = 'opos_app' and p.privilege in ('INSERT', 'DELETE')
          and not (c.relname || ' ' || p.privilege) = any(${appWrites}))
        or (r.role = 'opos_app' and c.relname = any(${adminTables}))
        or (r.role = 'opos_app' and p.privilege = 'SELECT'
          and c.relname = any(${appColumnReadTables}))
        or (r.role = 'opos_admin'
          and p.privilege in ('SELECT', 'UPDATE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'))
        or (r.role = 'opos_admin' and p.privilege in ('INSERT', 'DELETE')
          and not (c.relname || ' ' || p.privilege) = any(${adminWrites}))
        or r.role in ('anon', 'authenticated', 'service_role')
      )
    order by 1, 2, 3
  `
  if (overGranted.length > 0) {
    problems.push(
      `Privileges the runtime rules forbid: ${overGranted.map((r) => `${r.role} ${r.privilege} on ${r.table}`).join(', ')}`,
    )
  }

  // The same rules for column-level grants, which has_table_privilege does not see. opos_app
  // updates only the columns in appUpdates, never one that moves a row to another tenant or row.
  const overGrantedColumns = await sql<
    { role: string; table: string; column: string; privilege: string }[]
  >`
    select r.role, c.relname as table, a.attname as column, p.privilege
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    cross join (values ('opos_app'), ('opos_app_global'), ('opos_admin'), ('anon'), ('authenticated'), ('service_role')) r(role)
    cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('REFERENCES')) p(privilege)
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
      and has_column_privilege(r.role, c.oid, a.attnum, p.privilege)
      and not has_table_privilege(r.role, c.oid, p.privilege)
      and (
        (r.role = 'opos_app_global' and (p.privilege <> 'SELECT'
          or not (c.relname || '.' || a.attname) = any(${globalReads})))
        or (r.role = 'opos_app' and p.privilege = 'REFERENCES')
        or (r.role = 'opos_app' and p.privilege = 'INSERT'
          and not (c.relname || ' INSERT') = any(${appWrites})
          and not (c.relname || '.' || a.attname) = any(${appInserts}))
        or (r.role = 'opos_app' and p.privilege = 'SELECT'
          and c.relname = any(${appColumnReadTables})
          and not (c.relname || '.' || a.attname) = any(${appColumnReads}))
        or (r.role = 'opos_app' and p.privilege = 'UPDATE'
          and not (c.relname || '.' || a.attname) = any(${appUpdates}))
        or (r.role = 'opos_app' and c.relname = any(${adminTables}))
        or (r.role = 'opos_admin' and p.privilege = 'REFERENCES')
        or (r.role = 'opos_admin' and p.privilege = 'SELECT'
          and not (c.relname || '.' || a.attname) = any(${adminReads}))
        or (r.role = 'opos_admin' and p.privilege = 'INSERT'
          and not (c.relname || ' INSERT') = any(${adminWrites})
          and not (c.relname || '.' || a.attname) = any(${adminInserts}))
        or (r.role = 'opos_admin' and p.privilege = 'UPDATE'
          and not (c.relname || '.' || a.attname) = any(${adminUpdates}))
        or r.role in ('anon', 'authenticated', 'service_role')
      )
    order by 1, 2, 4, 3
  `
  if (overGrantedColumns.length > 0) {
    problems.push(
      `Column privileges the runtime rules forbid: ${overGrantedColumns.map((r) => `${r.role} ${r.privilege} (${r.column}) on ${r.table}`).join(', ')}`,
    )
  }

  // No runtime or Supabase API role holds anything on a sequence in public: ids are uuids.
  const sequenceGrants = await sql<{ role: string; sequence: string; privilege: string }[]>`
    select r.role, c.relname as sequence, p.privilege
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    cross join (values ('opos_app'), ('opos_app_global'), ('opos_admin'), ('anon'), ('authenticated'), ('service_role')) r(role)
    cross join (values ('USAGE'), ('SELECT'), ('UPDATE')) p(privilege)
    where n.nspname = 'public' and c.relkind = 'S'
      and has_sequence_privilege(r.role, c.oid, p.privilege)
    order by 1, 2, 3
  `
  if (sequenceGrants.length > 0) {
    problems.push(
      `Sequence privileges the runtime rules forbid: ${sequenceGrants.map((r) => `${r.role} ${r.privilege} on ${r.sequence}`).join(', ')}`,
    )
  }

  // A member of another role holds what that role holds, ownership and BYPASSRLS included, and may
  // SET ROLE to it: the runtime roles are members of none.
  const memberships = await sql<{ member: string; role: string }[]>`
    select pg_get_userbyid(a.member) as member, pg_get_userbyid(a.roleid) as role
    from pg_auth_members a
    where pg_get_userbyid(a.member) in ('opos_app', 'opos_app_global', 'opos_admin')
    order by 1, 2
  `
  if (memberships.length > 0) {
    problems.push(
      `Runtime roles that are members of other roles: ${memberships.map((r) => `${r.member} in ${r.role}`).join(', ')}`,
    )
  }

  // The other way round: a member of a runtime role may take it, with what it holds, BYPASSRLS on
  // two of them. The role that created one holds a membership that lets it do neither, only
  // manage the role, which is how Postgres leaves it.
  const actors = await sql<{ member: string; role: string }[]>`
    select pg_get_userbyid(a.member) as member, pg_get_userbyid(a.roleid) as role
    from pg_auth_members a
    where pg_get_userbyid(a.roleid) in ('opos_app', 'opos_app_global', 'opos_admin')
      and (a.inherit_option or a.set_option)
    order by 1, 2
  `
  if (actors.length > 0) {
    problems.push(
      `Roles that may act as a runtime role: ${actors.map((r) => `${r.member} as ${r.role}`).join(', ')}`,
    )
  }

  // opos_app is the role RLS holds to: it bypasses nothing and owns nothing, since an owner may
  // switch RLS off. opos_app_global and opos_admin bypass it on purpose and own nothing either.
  const appRole = await sql<{ bypasses: boolean }[]>`
    select rolsuper or rolbypassrls as bypasses from pg_roles where rolname = 'opos_app'
  `
  if (appRole[0]?.bypasses !== false) {
    problems.push('opos_app must not bypass RLS: it must exist without SUPERUSER and BYPASSRLS')
  }
  // No runtime role manages roles or databases, replicates or is a superuser.
  const attributes = await sql<{ role: string; held: string[] }[]>`
    select r.rolname as role, array_remove(array[
      case when r.rolsuper then 'SUPERUSER' end,
      case when r.rolcreaterole then 'CREATEROLE' end,
      case when r.rolcreatedb then 'CREATEDB' end,
      case when r.rolreplication then 'REPLICATION' end
    ], null) as held
    from pg_roles r
    where r.rolname in ('opos_app', 'opos_app_global', 'opos_admin')
      and (r.rolsuper or r.rolcreaterole or r.rolcreatedb or r.rolreplication)
    order by 1
  `
  if (attributes.length > 0) {
    problems.push(
      `Runtime roles with attributes they must not hold: ${attributes.map((r) => `${r.role} (${r.held.join(', ')})`).join(', ')}`,
    )
  }
  // The limits live in the role's settings, so they reach a session from its first query.
  const limits = await sql<{ role: string; config: string[] | null }[]>`
    select rolname as role, rolconfig as config from pg_roles
    where rolname in ('opos_app', 'opos_app_global', 'opos_admin') order by 1
  `
  for (const { role, config } of limits) {
    for (const [setting, value] of Object.entries(RUNTIME_TIMEOUTS)) {
      if (!config?.includes(`${setting}=${value}`))
        problems.push(`${role} lacks ${setting}=${value}`)
    }
  }
  // A setting of a role in one database beats the setting of the role itself.
  const overrides = await sql<{ role: string; database: string; config: string[] }[]>`
    select r.rolname as role, d.datname as database, s.setconfig as config
    from pg_db_role_setting s
    join pg_roles r on r.oid = s.setrole
    join pg_database d on d.oid = s.setdatabase
    where r.rolname in ('opos_app', 'opos_app_global', 'opos_admin') and s.setdatabase <> 0
    order by 1, 2
  `
  for (const { role, database, config } of overrides) {
    for (const [setting, value] of Object.entries(RUNTIME_TIMEOUTS)) {
      const found = config.find((entry) => entry.startsWith(`${setting}=`))
      if (found !== undefined && found !== `${setting}=${value}`) {
        problems.push(`${role} has ${found} in database ${database}, not ${value}`)
      }
    }
  }
  const owned = await sql<{ relname: string; owner: string }[]>`
    select c.relname, pg_get_userbyid(c.relowner) as owner
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and pg_get_userbyid(c.relowner) in ('opos_app', 'opos_app_global', 'opos_admin')
    order by 1
  `
  if (owned.length > 0) {
    problems.push(
      `Relations in public owned by a runtime role: ${owned.map((r) => `${r.relname} (${r.owner})`).join(', ')}`,
    )
  }

  // A security definer function runs as its owner, which bypasses RLS: it pins its search_path,
  // and no runtime role may call it directly. Its migration revokes EXECUTE from PUBLIC, on top of
  // the default db:roles removes. Any other function in public stays out of reach of
  // the Supabase API roles, which would call it through /rest/v1/rpc.
  const functions = await sql<
    { name: string; definer: boolean; pinned: boolean; callers: string[] }[]
  >`
    select p.proname as name, p.prosecdef as definer,
      coalesce(exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%'), false)
        as pinned,
      array(
        select r.role
        from (values ('opos_app', true), ('opos_app_global', true), ('opos_admin', true), ('anon', false), ('authenticated', false), ('service_role', false)) r(role, definer_only)
        where (p.prosecdef or not r.definer_only)
          and has_function_privilege(r.role, p.oid, 'EXECUTE')
      ) as callers
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
    order by 1
  `
  const unpinned = functions.filter((fn) => fn.definer && !fn.pinned)
  if (unpinned.length > 0) {
    problems.push(
      `Security definer functions without a pinned search_path: ${unpinned.map((fn) => fn.name).join(', ')}`,
    )
  }
  for (const fn of functions) {
    if (fn.callers.length > 0) {
      problems.push(
        `${fn.definer ? 'Security definer function' : 'Function'} executable by ${fn.callers.join(', ')}: ${fn.name}`,
      )
    }
  }

  // Supabase's API roles reach nothing in public, not even the schema, and the runtime roles use it
  // without creating in it.
  const schemaGrants = await sql<{ role: string; privilege: string }[]>`
    select r.role, p.privilege
    from (values ('anon', true), ('authenticated', true), ('service_role', true), ('opos_app', false), ('opos_app_global', false), ('opos_admin', false)) r(role, api)
    cross join (values ('USAGE'), ('CREATE')) p(privilege)
    where (r.api or p.privilege = 'CREATE')
      and has_schema_privilege(r.role, 'public', p.privilege)
    order by 1, 2
  `
  if (schemaGrants.length > 0) {
    problems.push(
      `Privileges on schema public the rules forbid: ${schemaGrants.map((r) => `${r.role} ${r.privilege}`).join(', ')}`,
    )
  }

  // The runtime roles hold nothing in auth. A function there stays executable through
  // PUBLIC, as Supabase leaves it; without usage on the schema no role reaches it, so only a direct
  // grant counts.
  const authGrants = await sql<{ grant: string }[]>`
    with runtime(role) as (values ('opos_app'), ('opos_app_global'), ('opos_admin'))
    select r.role || ' ' || p.privilege || ' on schema auth' as grant
    from runtime r cross join (values ('USAGE'), ('CREATE')) p(privilege)
    where has_schema_privilege(r.role, 'auth', p.privilege)
    union all
    select r.role || ' ' || p.privilege || ' on auth.' || c.relname
    from pg_class c
    cross join runtime r
    cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) p(privilege)
    where c.relnamespace = 'auth'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
      and has_table_privilege(r.role, c.oid, p.privilege)
    union all
    select r.role || ' ' || p.privilege || ' (' || a.attname || ') on auth.' || c.relname
    from pg_class c
    join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    cross join runtime r
    cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('REFERENCES')) p(privilege)
    where c.relnamespace = 'auth'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
      and has_column_privilege(r.role, c.oid, a.attnum, p.privilege)
      and not has_table_privilege(r.role, c.oid, p.privilege)
    union all
    select r.role || ' ' || p.privilege || ' on auth.' || c.relname
    from pg_class c
    cross join runtime r
    cross join (values ('USAGE'), ('SELECT'), ('UPDATE')) p(privilege)
    where c.relnamespace = 'auth'::regnamespace and c.relkind = 'S'
      and has_sequence_privilege(r.role, c.oid, p.privilege)
    union all
    select pg_get_userbyid(g.grantee) || ' EXECUTE on auth.' || f.proname
    from pg_proc f
    cross join lateral aclexplode(f.proacl) g
    where f.pronamespace = 'auth'::regnamespace
      and pg_get_userbyid(g.grantee) in ('opos_app', 'opos_app_global', 'opos_admin')
    order by 1
  `
  if (authGrants.length > 0) {
    problems.push(
      `Privileges in the auth schema the rules forbid: ${authGrants.map((r) => r.grant).join(', ')}`,
    )
  }

  // Supabase's automatic RLS would switch RLS on for a global table too, which then has no policy.
  const rlsOnGlobal = await sql<{ relname: string }[]>`
    select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relname = any(${globalTables})
      and c.relrowsecurity
    order by 1
  `
  if (rlsOnGlobal.length > 0) {
    problems.push(`Global tables with RLS on: ${rlsOnGlobal.map((r) => r.relname).join(', ')}`)
  }
  const eventTriggers = await sql<{ name: string }[]>`
    select e.evtname as name from pg_event_trigger e
    join pg_proc p on p.oid = e.evtfoid
    where p.pronamespace = 'public'::regnamespace
    order by 1
  `
  if (eventTriggers.length > 0) {
    problems.push(
      `Event triggers running a function in public: ${eventTriggers.map((r) => r.name).join(', ')}`,
    )
  }

  // OPOS ties public to auth through triggers on auth tables, and through nothing else. The
  // function schema is left out of the definition when the search_path shows it, so it is
  // compared apart.
  const authFound = await sql<
    { table: string; name: string; enabled: boolean; definition: string; schema: string }[]
  >`
    select c.relname as table, t.tgname as name, t.tgenabled in ('O', 'A') as enabled,
      regexp_replace(pg_get_triggerdef(t.oid), 'EXECUTE FUNCTION public\.', 'EXECUTE FUNCTION ')
        as definition,
      f.pronamespace::regnamespace::text as schema
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_proc f on f.oid = t.tgfoid
    where c.relnamespace = 'auth'::regnamespace and not t.tgisinternal
    order by 1, 2
  `
  for (const [table, triggers] of Object.entries(authTriggers)) {
    for (const [name, expected] of Object.entries(triggers)) {
      const found = authFound.find((t) => t.table === table && t.name === name)
      if (!found?.enabled) {
        problems.push(`auth.${table} lacks ${name}`)
      } else if (found.definition !== expected || found.schema !== 'public') {
        problems.push(
          `auth.${table}.${name} differs from its definition ${expected} (found ${found.definition} in schema ${found.schema})`,
        )
      }
    }
  }
  const foreign = authFound.filter(
    (found) => !Object.hasOwn(authTriggers[found.table] ?? {}, found.name),
  )
  if (foreign.length > 0) {
    problems.push(
      `Triggers in the auth schema outside the required list: ${foreign.map((r) => `auth.${r.table}.${r.name}`).join(', ')}`,
    )
  }

  return problems
}
