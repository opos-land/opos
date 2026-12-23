# OPOS — architecture

The rules of the code that no single file shows. How a part works is in its code and tests; product
intent and business rules are in [PRODUCT.md](PRODUCT.md); why a rule is so, and what is decided but
not built, in the [decision records](adr/README.md) and the [specs](specs/README.md); how to work
here in [AGENTS.md](../AGENTS.md).

## Applications and packages

```mermaid
graph LR
    portal["apps/portal"] -->|cookie| api["apps/api"]
    server["the portal's server"] -->|public routes| api
    panel["apps/panel"] -->|cookie| api
    admin["apps/admin"] -->|cookie| api
    api -->|secret key| auth["Supabase Auth"]
    api -->|client secret| google["Google"]
    api --> pg[("Postgres")]
    auth --> pg
    api -->|bucket key| s3[("S3 bucket")]
    api -->|signed| imgproxy["imgproxy"]
    imgproxy -->|signed URL| s3
```

| Part                | Role                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api`          | NestJS, Drizzle ([0005](adr/0005-build-the-api-with-nestjs-and-drizzle.md)), oRPC ([0006](adr/0006-define-the-api-in-an-orpc-contract.md)): the only backend, and the only holder of a Supabase URL or key                                                                                                                                                           |
| `apps/panel`        | the organizers' SPA, desktop-first; later also the scanner under `/scanner`                                                                                                                                                                                                                                                                                          |
| `apps/portal`       | the attendees' SPA, mobile-first: home page with the list of editions, account, convention and edition pages; a server beside it answers the document of each page with that page's head ([0091](adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md))                                                                                              |
| `apps/admin`        | the admins' SPA: the conventions with their suspension and deletion, the statistics of the platform, the reset of an account's two-factor authentication, the reports of profiles and their takedown, the log ([0029](adr/0029-ship-four-web-applications.md))                                                                                                       |
| `packages/contract` | the oRPC contract with zod schemas, the single source of the API's shape                                                                                                                                                                                                                                                                                             |
| `packages/db`       | schema, migrations, database roles, seed, verification, the scripts that grant the admin role and take it away                                                                                                                                                                                                                                                       |
| `packages/i18n`     | locales, detection, formatters and the shared catalog                                                                                                                                                                                                                                                                                                                |
| `packages/theme`    | the look of the three frontends: fonts, the tokens of both themes, radii, shadows, the index card ([0172](adr/0172-keep-the-look-of-the-three-frontends-in-one-theme-package.md))                                                                                                                                                                                    |
| Supabase            | a hosted project per environment, in the EU, on the Free plan until production needs Pro: Postgres and Supabase Auth only, the Data API off ([0113](adr/0113-run-every-supabase-project-on-the-free-plan-until-production-needs-pro.md)) and PostgREST pointed at an empty schema ([0203](adr/0203-point-postgrest-at-an-empty-schema-while-the-data-api-is-off.md)) |
| S3 bucket           | the uploaded files, one private bucket per environment, in the EU and encrypted at rest; the API holds its key, which opens it alone ([0041](adr/0041-keep-uploaded-files-in-an-s3-bucket-behind-the-api.md)), and so does the seed, on `local` and `dev`, for its demo files ([0045](adr/0045-let-the-seed-put-its-demo-files-into-the-bucket.md))                  |
| imgproxy            | makes an image's master and its variants, reached by the API alone with signed requests, reading one object at a URL the API signed for a minute ([0042](adr/0042-keep-a-cleaned-master-of-an-image-and-make-its-variants-in-imgproxy.md))                                                                                                                           |

- The packages have no build step; only the translation catalogs compile.
- **The BFF boundary**
  ([0004](adr/0004-make-the-api-the-only-backend-with-the-session-in-cookies.md)). The panel, the
  portal and the admin application talk to the API alone: no `@supabase/*` package, Supabase
  URL or key, or `VITE_*` variable naming Supabase in their sources or bundles. The `react`
  ESLint preset refuses the import, [bff-boundary.mjs](../scripts/bff-boundary.mjs) the rest (a
  hook, `pre-commit`, and CI over the built bundles), and every e2e scenario a request that leaves
  the API and the page's own origin.
- **Files** are uploaded and read through the API alone: no browser reaches the bucket or
  imgproxy. The storage in `apps/api/src/modules/files` knows a file's owner, an account, a
  convention or an edition, and nothing of what it is for; a feature declares its kinds of file,
  with the variants of a kind of images, and its own routes take and serve them under its own
  requirement. A file never changes, keeps only the inert types PDF, JPEG, PNG and WebP, each
  checked against its content, and an image is kept as a cleaned master, decoded only by imgproxy.
  A variant is WebP, but one a kind declares as JPEG for a reader that takes no WebP, the place a
  shared link is pasted in ([0150](adr/0150-serve-the-picture-of-a-shared-link-as-jpeg.md)); a kind
  may name the least size of an image it takes, judged on the upright master before anything is
  kept.
- **The admin** works in the admin application, through the admin routes of the API
  ([0029](adr/0029-ship-four-web-applications.md)). Only granting the admin role and taking it
  away are scripts, run on the server as `postgres` (`pnpm db:admin:grant`,
  `pnpm db:admin:revoke`): no route and no screen does either.

Dev's deployment is described in [infra](../infra/README.md)
([0158](adr/0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md)); a
deployed environment reaches its database through Supavisor's session mode, over IPv4, with TLS
verified against Supabase's CA ([0115](adr/0115-reach-postgres-through-supavisors-session-mode-with-verified-tls.md)). Production's
backups, every six hours and before every release into a bucket of their own, the uploaded files
once a day beside them, with a copy Dev's server pulls
([0114](adr/0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md),
[0139](adr/0139-back-up-the-uploaded-files-as-an-encrypted-archive-beside-the-dumps.md),
[0162](adr/0162-let-the-backups-key-read-back-what-it-uploads.md),
[BACKUPS.md](../infra/BACKUPS.md)), come before its first deployment while its Supabase project is on
the Free plan, which keeps none
([0113](adr/0113-run-every-supabase-project-on-the-free-plan-until-production-needs-pro.md)); the modules
[waiting for their domain owner](#modules-waiting-for-their-domain-owner) have only their rules. Each
environment's states, their passphrase and its secrets have a copy outside Scaleway, in one item of
the operators' Bitwarden that an operator writes after an apply
([0148](adr/0148-keep-a-copy-of-each-environments-state-and-secrets-in-bitwarden.md)).

## Tenant isolation

Row-level multitenancy under RLS, not only a `where` in code
([0002](adr/0002-isolate-tenants-by-row-under-postgres-rls.md)). A tenant table carries its own
`tenant_id` (never only an `edition_id`), a composite foreign key to its parent's `(id, tenant_id)`
and an index starting with `tenant_id`.

| Role                                    | May                                                                                                                               | Used by                                                                                                                                                    |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `postgres`                              | owns the OPOS tables; `BYPASSRLS`, not a superuser                                                                                | migrations, `db:*` scripts, the seed, the backup; never the running API                                                                                    |
| `opos_app`                              | `select`; `insert`, `delete` and per-column `update` only where the API writes; bypasses nothing, owns nothing, member of no role | the API                                                                                                                                                    |
| `opos_app_global`                       | `BYPASSRLS`; `select` on the columns the cross-tenant queries read, nothing else                                                  | `GlobalDbService` alone                                                                                                                                    |
| `opos_admin`                            | `BYPASSRLS`; only what the admin routes read and write, its reads by column                                                       | `AdminDbService`, `AdminProfilesDb` and `AdminStatisticsDb` alone ([0030](adr/0030-guard-admin-access-with-its-own-role-application-and-second-factor.md)) |
| `anon`, `authenticated`, `service_role` | nothing in `public`                                                                                                               | nobody                                                                                                                                                     |

`pnpm db:roles` ([roles.ts](../packages/db/src/roles.ts)) sets the runtime roles up with their
timeouts, strips Supabase's default grants and points PostgREST at an empty schema
([0203](adr/0203-point-postgrest-at-an-empty-schema-while-the-data-api-is-off.md)); it runs on
every new database, after a change to it, in every release and after every restore.

- **Policy.** A covered table has RLS enabled and forced, and one permissive policy
  `tenant_isolation` with `USING` and `WITH CHECK` both
  `tenant_id = (select current_setting('app.tenant_id')::uuid)` (`id` on `tenants`), without
  `missing_ok`, so a missing context raises. No other permissive policy may exist.
- **Context.** A tenant request is one transaction on `opos_app`:
  [setTenantContext](../packages/db/src/rls.ts) sets `set_config('app.tenant_id', $1, true)` and
  refuses any other role, and repositories take it from `TenantContextService.tx()`, which throws
  outside one. Without the tenant header, `withTenant` opens it from a cross-tenant lookup or a
  verified token. The queries that decide access filter on the tenant themselves too. No tenant
  transaction goes on for a suspended tenant: the check sits where the transaction opens, so it
  holds for every way in (`403` `tenant.suspended`;
  [0031](adr/0031-suspend-a-tenant-before-deleting-it.md)).
- **Global tables.** `accounts`, `account_recovery_codes`, `account_files`, `account_profiles`,
  `account_avatars` and `profile_reports` have no RLS: column privileges limit them, and the API
  reaches there only the account a verified token, a fresh session or a signed hook names; the
  sweep alone removes an account's file nothing points at.
  Another account is read only in a tenant transaction, through a tenant table, by a confirmed
  email behind a write permission and a rate limit of the tenant, or by the confirmed email of
  an order as it is paid and of the recipient of an order's email as it is written, which
  answer nothing to anyone: the recipient's account is read for its language and for whether
  the order is on it, and these shape the email to that email address alone; by its own publication,
  as the profile it published and the avatar it uploaded, which answer its public name and never
  its identifier or its email address
  ([0071](adr/0071-let-anyone-read-the-profile-an-account-published.md)); or behind
  `@RequireAdmin`, as a tenant's head, as an account an entry of the log names, as an account
  whose profile was reported or taken down, by its email address for a new tenant's first
  head, for a reset of two-factor authentication and for its profile, or counted with every other
  for the statistics of the platform, which answer numbers alone.
  `opos_app` never sets the identifier of a profile's page or what a takedown sets, and reads
  nothing a report says; an avatar is a row added and removed, never changed. A change of a
  profile, of its avatar or of its reports holds the profile's row first, as a takedown does, so
  that neither overtakes the other.
  The admin's tables are global too, and `opos_app` and `opos_app_global` hold nothing on them:
  `admins` is written by `postgres` alone, each grant bound to the one verified factor its account
  holds; `admin_actions` only grows, each entry dated by the database, a grant and a withdrawal
  of the role recorded by a script alone; and `retired_tenant_slugs` is out of every runtime
  role's reach, written and read by triggers of `tenants`.

**Cross-tenant queries** run only in
[GlobalDbService](../apps/api/src/common/database/global-db.service.ts):

| Query                                   | Bound                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a tenant by slug                        | its public columns, and whether it is suspended: a public route answers a suspended one as an unknown URL                                                                                                                                                                                                                                                                                                             |
| `GET /me/memberships`                   | the session's account; expired memberships left out, and the editions of a suspended tenant                                                                                                                                                                                                                                                                                                                           |
| `GET /me/schedule`                      | the session's own likes; published editions only, of tenants not suspended                                                                                                                                                                                                                                                                                                                                            |
| `GET /me/order-editions`                | the session's account: the editions its orders are attached to, published and of tenants not suspended, with what anyone reads of each; no order is read across tenants, each convention's are read in its own transaction                                                                                                                                                                                            |
| `GET /public/editions`                  | publication: the published editions of tenants not suspended, with the columns anyone reads of each one convention at a time; where a coming edition's ticket sales stand is told from one read of the page's editions, of the ticket types an opened shop does not hide and the places orders hold of them, which answers the summary alone ([0112](adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md)) |
| `DELETE /me`                            | the session's account; answers only whether it is a tenant's last head                                                                                                                                                                                                                                                                                                                                                |
| the sweep of files                      | the API's own job; the identifiers, owners and kinds of files, and whether a feature's row points at one                                                                                                                                                                                                                                                                                                              |
| a payment attempt by its identifier     | a provider's notification, by its URL or, from a provider that notifies one address an account, by its body; or the URL of the fake provider's pay page; it answers the tenant and the provider alone, and nothing counts before the provider's signature holds                                                                                                                                                       |
| the orders whose hold ended             | the API's own job; identifiers and the end of the hold a page continues from alone, of tenants not suspended                                                                                                                                                                                                                                                                                                          |
| the payment attempts to ask about again | the API's own job; identifiers and the end of the hold a page continues from alone, of expired orders of tenants not suspended                                                                                                                                                                                                                                                                                        |
| the invitations expired for long        | the API's own job; identifiers alone, of tenants not suspended, never the email address invited ([0202](adr/0202-keep-a-pending-invitation-in-the-database.md))                                                                                                                                                                                                                                                       |
| the emails of orders that are due       | the API's own job; identifiers alone, of tenants not suspended                                                                                                                                                                                                                                                                                                                                                        |
| a scanner by a hash                     | the pairing code or the token the caller sent, by its hash; it answers the scanner and its tenant alone, and the device is judged in that tenant's transaction                                                                                                                                                                                                                                                        |
| an order link by a hash                 | the token the caller sent, by its hash; it answers the link's tenant alone, and the link and its order are read in that tenant's transaction                                                                                                                                                                                                                                                                          |
| a shop verification link by a hash      | the token the caller sent, by its hash; it answers the link's tenant alone, its two columns joining `globalReads`, and the link and everything it shows are read in that tenant's transaction by queries that filter on the tenant themselves ([0181](adr/0181-show-a-shop-not-yet-open-to-the-holder-of-a-verification-link.md))                                                                                     |
| the editions whose reminder may be due  | the API's own job; identifiers, the tenant's time zone and the start a page continues from alone, of published editions of tenants not suspended                                                                                                                                                                                                                                                                      |
| a published profile by its identifier   | the account's own publication: the public name and what the profile's page shows, of a profile published and not taken down, and nothing that names the account                                                                                                                                                                                                                                                       |
| whose avatar a file is                  | the avatar is public from its upload; it answers the account to the API alone, which then serves the file                                                                                                                                                                                                                                                                                                             |

A new one is bound by the session's account or its confirmed email address, a secret the caller
proved (a signature, a link or device token), the API's own job, or publication: an edition's,
for what anyone already reads one convention at a time
([0043](adr/0043-list-every-published-edition-on-the-portals-home-page.md)), or an account's own,
of its profile and its avatar
([0071](adr/0071-let-anyone-read-the-profile-an-account-published.md)); it joins this table
and puts its columns into `globalReads` of [verify.ts](../packages/db/src/verify.ts). What a query
bound by publication answers is the schema of its route: a field added there is public at once,
for every convention, or for every account that published its profile.

**The ticket sales of the list are the one cross-tenant read of what a tenant sells.** To tell
where a coming edition's ticket sales stand without a transaction of every listed edition's
tenant, `listedTicketSales` reads across tenants what the state of a ticket type in the shop's
offer depends on, and the sum of the places orders hold of it: rows that are not public as they
stand, of which the route answers the summary alone
([0112](adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md)). It is an exception for
that route, never a pattern: no other feature reads a tenant's catalog or orders across tenants,
and a slow tenant read is made faster inside its tenant's transaction. The read, its filters and
its columns in `globalReads` change only on the user's explicit request, with a decision record
that supersedes 0112. A process runs four of these reads at once, two of one client IP address,
since one page may read many rows on the pool every tenant's public pages share.

**The admin routes** read and write across tenants on `opos_admin`, only in
[AdminDbService](../apps/api/src/modules/admin/admin-db.service.ts), and in
[AdminProfilesDb](../apps/api/src/modules/admin/admin-profiles.db.ts) and
[AdminStatisticsDb](../apps/api/src/modules/admin/admin-statistics.db.ts), which take their
connection from it, and only behind `@RequireAdmin`: their bound is the admin role of the session's
account. They never open a tenant transaction, read nothing of a tenant's team but its heads and
nothing of its programme, and write each change with its entry of the log in one transaction. Of a
tenant's editions they read when each takes place, whether it is published and whether its shop is
open, and of its files the size, never a name of either; of its orders, prices and payments
nothing, not even a total
([0204](adr/0204-let-the-admin-count-editions-shops-and-files-across-tenants-and-never-orders.md)).
Of a profile they read what it shows, its state and its reports, and write a takedown, a
restoring, a closed report and a cleared name, never what a profile says
([0074](adr/0074-take-a-profile-down-with-a-reason-and-change-nothing-it-says.md)). What the role
may reach is in `adminReads`, `adminWrites`, `adminInserts` and `adminUpdates` of verify.ts.

**Migrations.** RLS, grants and triggers are hand-written in the PR of their table; a merged
migration never changes. `opos_app` never updates `id`, `tenant_id` or a column pointing at an
account or another row, but for three pointers that their row's constraints keep within its
tenant: of an order's line, kept within its edition too, the variant a merchandise line names
([0058](adr/0058-let-the-api-change-the-variant-an-order-line-names.md)) and the scanner that
marked a line handed out
([0065](adr/0065-let-the-api-name-the-scanner-that-marked-a-hand-out.md)); and the org a scanner
answers to ([0146](adr/0146-make-a-scanner-the-orgs-who-gives-it-a-new-pairing-code.md)). `tenants` rows are inserted, deleted, suspended and given a new slug only by
`opos_admin`, behind the admin routes, and by the seed; `opos_app` updates `name`, `default_locale`,
`timezone` and `link_preview_description` alone. Nothing is written into `auth`; OPOS's triggers on `auth.users` and
`auth.mfa_factors` are listed in verify.ts. A `security definer` function pins `search_path = ''`
and no runtime role may execute it; constraints have explicit names, since errors map to codes by
them. `pnpm db:verify` checks the policies, grants, roles, functions and triggers, each check with a
case in [verify.test.ts](../packages/db/test/verify.test.ts);
[check-migrations.mjs](../scripts/check-migrations.mjs) refuses a change to a merged migration.

## Invariants

| #   | Invariant                                                                                                                   | Enforced by                                                                                                                                                                                                                                   |
| --- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | At most one active edition per tenant                                                                                       | a partial unique index; activation locks the tenant row                                                                                                                                                                                       |
| 2   | At least one `head` per tenant, also against deleting the last head's account                                               | constraint triggers deferred to commit, locking the tenant row                                                                                                                                                                                |
| 3   | An edition membership stays in the tenant of its membership and edition                                                     | composite foreign keys                                                                                                                                                                                                                        |
| 4   | A tenant write carries the tenant of the context                                                                            | `TenantContextService.tx()`; `WITH CHECK`                                                                                                                                                                                                     |
| 5   | Every `auth.users` row has exactly one `accounts` row                                                                       | an insert trigger, a cascading foreign key                                                                                                                                                                                                    |
| 6   | A `head` never expires and holds no tenant-level permission                                                                 | check constraints                                                                                                                                                                                                                             |
| 7   | An attendee registration stays in its edition's tenant and goes with its account                                            | a composite foreign key, a cascade                                                                                                                                                                                                            |
| 8   | Speakers, likes and reviews stay in the tenant of their programme item                                                      | composite foreign keys                                                                                                                                                                                                                        |
| 9   | A limit on what is sold holds under concurrent sales and changes of the limit                                               | a sale, and a change of a capacity, a stock or a discount code's limit, lock the rows carrying the limit in one fixed order before counting, a discount code's last ([0053](adr/0053-lock-the-rows-that-carry-a-limit-in-one-fixed-order.md)) |
| 10  | Two scans of one ticket never act on the same state                                                                         | a hand-out is one update that matches only a line not yet handed out, by a scanner and in the panel alike                                                                                                                                     |
| 11  | A scanner works only inside its tenant and edition                                                                          | the transaction of the tenant its token named; every query filters on that tenant, and a scan reads the orders of the scanner's edition alone                                                                                                 |
| 12  | `accounts.mfaEnabledAt` is set exactly while a verified factor exists                                                       | the trigger on `auth.mfa_factors`, locking the account row                                                                                                                                                                                    |
| 13  | A tenant is deleted only while suspended                                                                                    | the statement that deletes it judges the suspension itself                                                                                                                                                                                    |
| 14  | The slug of a deleted tenant is never a tenant's again; the seed and a local test run free the slugs of their own tenants   | triggers of `tenants`: one retires the slug with the tenant, one refuses it after the unique index, and any slug above READ COMMITTED, where it could not see one retired since                                                               |
| 15  | An order holds at most one ticket                                                                                           | a partial unique index ([0083](adr/0083-hold-at-most-one-ticket-in-an-order.md))                                                                                                                                                              |
| 16  | What an order names is never deleted from under it: its edition, what it sold, what its ticket holder answered and accepted | foreign keys that do not cascade ([0048](adr/0048-keep-what-an-order-names-with-foreign-keys-that-do-not-cascade.md))                                                                                                                         |
| 17  | No ticket type allows an age band its edition blocks                                                                        | blocking a band and adding or changing a ticket type are writes, which read the other's rows only once they hold the tenant's write lock                                                                                                      |

Invariant 7 belongs to a [module not built yet](#modules-waiting-for-their-domain-owner);
[invariants.test.ts](../packages/db/test/invariants.test.ts),
[tenants.test.ts](../packages/db/test/tenants.test.ts) and
[accounts.test.ts](../packages/db/test/accounts.test.ts) cover the database-side ones.

## Permissions

The model is in [PRODUCT.md](PRODUCT.md#5-roles-and-permissions), the decision in
[permissions.ts](../apps/api/src/common/permissions/permissions.ts).

- `none < read < write`. A `head` passes every check; an expired membership counts as none, its
  expiry measured when the read runs (`statement_timestamp()`), not when the transaction began.
- Tenant-level permissions (`settings`, `branding`, `shop`) never grant edition-level ones
  (`program`, `editionPage`, `websiteContent`, `tickets`), and no edition-level one grants another.
  One read crosses them: a page's link preview shows, read-only, the description and the picture
  it takes from the edition's page or the convention's page, and the shop's route serves the
  picture of its own edition's page it shows, since anyone reads them once the edition is
  published ([0149](adr/0149-let-the-orgs-choose-the-picture-and-the-description-of-a-shared-link.md)).
- An edition opens to a head, to `settings` read access, and to read access to `websiteContent`,
  `editionPage` or `tickets` in it; `program` opens none. The panel's menus and the API's preview
  of an edition apply the same rule, each from its own side.
- A non-member gets `403` whatever edition it names, one that does not exist too. For a member, a
  row of another tenant or of another parent than the path names, and an identifier that is not a
  uuid, are `404`; so is a row of another parent that a body names.
- A tenant route takes exactly one of `@RequireTenant`, `@RequireEdition` or, as the exception,
  `@InTenant`: no membership, so the handler's filters are its only guard, and no write lock, so it
  lowers nobody's access. Each applies `JwtAuthGuard`.
- An admin route takes `@RequireAdmin` and nothing else: `JwtAuthGuard`, then the admin
  application's `Origin` (`403` `request.origin-denied`), the role (`403` `permission.denied`),
  two-factor authentication on (`403` `admin.mfa-not-enabled`) with the factor of the grant (`403`
  `admin.grant-outdated`), and a recent sign-in. No route grants the role or takes it away
  ([0030](adr/0030-guard-admin-access-with-its-own-role-application-and-second-factor.md)).
- A route at `write` checks, waits in its tenant's queue in the API process, takes the tenant's
  advisory lock and checks again (`503` `request.busy` past the limit;
  [0008](adr/0008-serialize-the-writes-of-a-tenant.md)). Every route that lowers a member's access
  is a write route, except `DELETE /me`, which lowers only the account's own; reads neither queue
  nor lock.
- Anti-escalation is set in PRODUCT.md and enforced by the API on locked memberships. An invitation
  stands only while its sender could still send it. Its link carries the tenant and its identifier
  alone, and what it grants is read from its row, which is never updated: sent again, it is a new
  row ([0202](adr/0202-keep-a-pending-invitation-in-the-database.md)). Whatever locks both locks the
  sender's membership before the invitation, and a new membership is added after the invitation of
  its address is deleted.

## Sessions and sign-in

- The API keeps the session Supabase Auth issues in `HttpOnly`, `SameSite=Strict` cookies on its own
  host, `Secure` beyond local `http`. No response carries a token
  ([0004](adr/0004-make-the-api-the-only-backend-with-the-session-in-cookies.md)).
- **The portal and the panel share one session**, a single pair of cookies: an account signed in
  to one is signed in to the other, and signed out of both at once. The admin application keeps a
  pair of its own. The request's `Origin` chooses the pair that is read, and a request without the
  `Origin` of an application has no session
  ([0161](adr/0161-share-one-session-between-the-portal-and-the-panel-and-keep-the-portals-origin-to-its-own-routes.md)).
- **The portal's origin reaches only the routes its own screens call**, the ones the contract marks
  `portal`; any other route answers it `403` `request.origin-denied` before any guard, whoever is
  signed in. The portal shows what conventions write and runs the trackers a visitor consented to,
  so a flaw in one of its pages opens no route of the panel. A route takes the mark when a screen
  of the portal starts to call it, never before; `apps/api/src/common/http/portal-origin.test.ts`
  names every marked route, and `apps/portal/src/app/api-routes.test.ts` refuses a call of the
  portal to a route without the mark.
- **The tunnel to the error tracker**, `POST /errors/{app}`, is the one route outside the contract
  each application's origin reaches, its own path alone: the portal `/errors/portal`, the panel
  `/errors/panel`, the admin application `/errors/admin`. It is answered before the rules above
  and below, none of which it needs: it reads no cookie and no `Authorization`, so it acts as no
  one, answers `403` to a request whose `Origin` is missing or is not the application's own, takes
  the SDK's `text/plain` envelope up to 200 KiB, forwards only the events that are JSON objects,
  scrubbed, and answers the browser nothing of what the tracker said
  ([0194](adr/0194-send-the-frontends-errors-through-a-tunnel-on-the-api.md)).
- Only the API calls Supabase Auth, with the secret key and the visitor's IP address in
  `Sb-Forwarded-For`; a refusal reaches the browser as a code `auth.<error_code>`, never as its
  text. Its emails go through a signed hook to the API, which renders them.
- **The API runs Google sign-in** and no browser meets a Supabase address: Google returns to the
  API's own callback, the only redirect URI of each environment's Google client. The flow's PKCE
  verifier, `state` and `nonce` wait in a cookie of the API; the callback refuses a `state` that
  is not the cookie's before it asks anyone, exchanges the code at Google with the client secret,
  and hands the ID token to Supabase Auth's `id_token` grant, which issues the session
  ([0168](adr/0168-run-google-sign-in-in-the-api-and-hand-supabase-auth-the-id-token.md)). A
  deployment does not start without the Google client.
- `JwtAuthGuard` accepts ES256 alone, against the project's JWKS, with `aud = authenticated`,
  `iss = <SUPABASE_URL>/auth/v1`, `exp`, a uuid `sub`, no `is_anonymous` and an `accounts` row. The
  session travels only in the cookies: a token in `Authorization` is no session. Keys out of reach
  answer `503`, never `401`: an outage signs nobody out.
- A request that changes state with a session cookie needs the `Origin` of an application (`403`
  `request.origin-denied`) and a JSON body (`415`): with `SameSite=Strict`, the CSRF protection.
  CORS names the applications, never `*`.
- **The admin application** has an origin and a cookie pair of its own, its refresh cookie kept for
  30 minutes. Its origin reaches only the admin routes, sign-in, refresh, sign-out, the code of
  two-factor authentication and the account's own name, language and theme; anything else answers
  `403` `request.origin-denied`, so a flaw in it cannot change an admin's credentials
  ([0030](adr/0030-guard-admin-access-with-its-own-role-application-and-second-factor.md)). An API
  process without the admin application's URL and the connection of `opos_admin` serves none.
- **The password comes after the confirmation**: a sign-up takes none, and the button of a link
  that confirms the email address, never its opening, replaces any password set before. **An email address
  leads to an account only once confirmed**, in every lookup by email; sign-up, resending and
  password reset answer alike for any email address, and no sooner than a second, so their time
  tells nothing either; together they mail one address five times an hour, whoever asks, and
  Supabase Auth's mail used up is logged as an error, since nobody gets a link meanwhile. The send-email hook answers before its email is sent and logs a failed
  send ([0142](adr/0142-answer-the-mail-routes-in-a-time-no-address-sets.md)).
- `DELETE /me`, `PUT /auth/password`, `POST /auth/mfa/enroll` and `DELETE /auth/mfa` need a
  sign-in younger than 5 minutes (`session.reauthentication-required`); a recovery code needs none,
  it is the proof. To the portal's origin a sign-in is recent only when it was made in the portal:
  the API records where the browser last signed in, in which session and when, a password, a
  link of an email, Google or the code of a second factor, never a refresh. The record counts
  for the sign-in it names alone, so a sign-in at the panel, and another account's at the
  portal, open none of these routes to a page of the portal, which asks to sign in again. The
  panel's origin takes a sign-in made in either. A new password and a factor the account removes itself end the account's other
  sessions; a reset of two-factor authentication by an admin ends none, since Supabase Auth's
  admin API ends a session only with that session's own token. Every admin route needs a sign-in
  younger than 30 minutes, and deleting a tenant and resetting an account's two-factor
  authentication one younger than 5.
- A route that acts through Supabase Auth with the session itself, two-factor authentication's
  and the change of a password, acts only when the refresh cookie is of the same account and
  session as the access cookie the guard verified, after a refresh of a session near its end; a
  pair of two sessions answers `401` and clears the cookies
  ([0141](adr/0141-act-on-a-session-only-when-its-two-cookies-are-one-session.md)).
- **Two-factor authentication.** With a verified factor, a session below `aal2` reaches only the
  code routes, refresh and sign-out; every other route answers `401` `session.mfa-required` before
  any permission check, by invariant 12, so an older token loses access at once.
- A redirect, Google sign-in's included, leads only to a path of the application that started it.
- Over https every cookie of the API, the Google sign-in's included, has a `__Host-` name and the
  path `/`, so no other host under `opos.land`, Dev's among them, can set one the API reads
  ([0122](adr/0122-write-the-records-of-opos-land-at-cloudflare-from-productions-opentofu.md)), and
  it reads a cookie's name as the browser keeps it, stripped of spaces and tabs alone, and no
  cookie of a name sent twice; local `http` keeps the plain names, which a browser takes without
  `Secure`. The API serves the files a tenant or an account uploaded from its own origin, but only
  inert types, under their stored type with `nosniff`, a content security policy that allows
  nothing and sandboxes them, a resource policy of the same site, and a PDF as a download.

## API conventions

- The contract is the single source of the API: a route starts from `publicRoute`, `accountRoute`,
  `tenantRoute`, `adminRoute` or `scannerRoute` of [common.ts](../packages/contract/src/common.ts)
  ([0006](adr/0006-define-the-api-in-an-orpc-contract.md)). A scanner's route is called by a
  device with no session and no membership, named by its token in `Authorization: Bearer`, the
  one bearer credential the API takes
  ([0059](adr/0059-pair-a-scanner-with-a-code-and-know-it-by-a-token.md)). An admin route lives under `/admin/`,
  and nothing else does.
- An error is `{ code, params?, message }`, its code in
  [errors.ts](../packages/contract/src/errors.ts). The UI shows the code through the catalog, never
  the English `message`.
- An identifier a route of the contract takes reaches its handler in small letters, as Postgres
  answers every `uuid`, so a handler compares the two as they are: the contract names it through
  `uuid` or, where a handler answers `404` for one that is no uuid, `textId` of
  [common.ts](../packages/contract/src/common.ts), never through `z.uuid()` or plain text
  ([0188](adr/0188-give-every-identifier-a-request-names-in-small-letters.md)).
- A tenant request is one transaction: an exception or a status of `300` or more rolls it back, and
  the response waits for the commit
  ([0007](adr/0007-run-each-tenant-request-in-one-transaction.md)).
- A deployed environment's database is tens of milliseconds from the API, so a request is as slow
  as its round trips to it. Every statement Drizzle sends costs one from its first run, and none is
  kept on a connection, where a migration would leave it stale
  ([0178](adr/0178-send-every-statement-drizzle-sends-in-one-round-trip.md)). A statement holding
  an array, a date or an object as a value is described first, a round trip more, and holds back
  the statements issued behind it, so the API sends none and every API test fails on one.
  Statements that do not wait for each other's answer are sent together and cost one between them,
  up to a hundred unanswered on a connection: the server runs them in the order sent, their answers
  are judged in that order, and nothing a later one answered is used when an earlier one failed.
  Each runs in a snapshot of its own, and another transaction may commit between any two: the read
  that decides how the others are judged goes first, and one that must agree with it states the
  same condition itself. What opens a tenant transaction travels so, the tenant context, the
  suspension, the tenant's write lock and the actor's access, and the tenant is looked up beside
  the account ([0179](adr/0179-send-what-opens-a-tenant-transaction-together.md)). A batch costs
  no round trip more for being too long for one write: the sockets of the pools have Nagle's
  algorithm off ([0180](adr/0180-turn-nagles-algorithm-off-on-the-connections-to-postgres.md)).
  What a request
  makes around its handler is counted in
  [round-trips.test.ts](../apps/api/test/round-trips.test.ts), which fails on one more. Where the
  order of a batch carries a rule, as a lock sent before what is counted under it or a read before
  those it decides, the same test names the statements in the order sent.
- Outbound I/O never runs inside a transaction. Started by a tenant request, it waits for the
  commit (`afterCommit`), and its failure is logged while the response stands; a send the business
  cannot lose keeps an outbox. A call to Supabase Auth outside a transaction answers with its own
  failure.
- **A route that takes a file** (`takesFile` in the contract, `@TakesFile` in the API) is a write:
  its requirement is judged, then the file in its JSON body, up to what its largest file needs as
  base64 and 21 MB at most, is received outside every transaction, then its one transaction keeps
  it; every other route keeps the default body limit. Nothing of it is stored before the rest of
  its input passed the route's schema and its owner has room for it, which keeping it judges
  again.
  Its body is read only once its headers show a session whose account has uploads left this hour,
  of which it spends one, and while its process holds a slot for it, four at once and two of an
  account; anything else is answered before a byte of the body is read
  ([0140](adr/0140-admit-an-upload-before-its-body-is-read.md)).
  **A route that serves a file** (`servesFile`, `@ServesFile`) is judged in a short transaction and
  reads the bucket outside every transaction. A process serves 24 files at once, six to one client
  IP address, each holding its slot until its answer ends, since the file is held in memory until
  its client has read it. A public route serves only a file that is for
  everyone, after its own check in a short transaction of the tenant its URL names, or, for an
  avatar, after the cross-tenant lookup of whose avatar the file is, and never takes one. A route
  of the account takes a file the same way, with the session in place of the requirement and the
  account's own transaction. The routes that take a file share one rate limit per account, and
  those that take an account's own files a second one a day, since a replaced file stays
  recoverable in the bucket. A process asks imgproxy for two images at once, and imgproxy decodes
  two and queues a few more, refusing the rest, so that decodes of large sources fit its memory.
  The bucket or imgproxy out of reach stops nothing else of the API.
- **A route that asks outside before it writes** (`@Prepares`), as connecting a payment provider
  account does, is a write: its requirement is judged, then the call out runs outside every
  transaction, then its one transaction judges the actor again and acts on the answer. An answer
  for an actor refused meanwhile is stored nowhere. A route that asks no membership may prepare
  too, as placing an account's order does for its bot check, and one that asks outside between
  its writes (`@CallsOut`), as the start of a payment attempt does, runs its handler outside
  every transaction and opens its tenant's own.
- **The API's own jobs** run in each process, each safe with several: the sweep of files daily
  behind an advisory lock, so one process sweeps at a time, removing, once older than 24 hours,
  a file's row nothing points at and an object no row explains; the expiry of orders every
  minute and the outbox of their emails every quarter of a minute, each claiming a row under a
  lock another process skips; the question asked once more about the payment attempts of
  expired orders every quarter of an hour, on a clock of its own so that no provider's answer
  holds an expiry back, which two processes may each ask while the order's lock lets one take
  the payment; the reminders before an edition every five minutes, each queued
  under a lock of its edition's shop row, so a second process finds it gone out; the removal of
  the profile reports closed twelve months before and of the invitations expired thirty days
  before, both daily, which two processes do once. A job finds its
  rows across tenants by identifiers alone, passes a suspended tenant's by, and acts on each in
  its own tenant's transaction.
- Every route has a default rate limit per account, or per IP address without a session; a route open
  to abuse adds its own in code
  ([route-rate-limit.ts](../apps/api/src/common/rate-limit/route-rate-limit.ts)). A limit counts
  against what the request proves, an account by its session, a scanner or an order link by its
  token, and against the client IP address only where the request proves nothing or guesses; a
  guess is counted once it is known to be one
  ([0095](adr/0095-count-a-rate-limit-against-what-a-request-proves.md)). A wrong password counts
  besides against the email address it was tried for, from any client IP address, and an address
  that used its tries up is refused before Supabase Auth is asked
  ([0143](adr/0143-count-wrong-passwords-against-the-email-address-they-were-tried-for.md)). The
  routes a scanner calls under its token skip the default limit, which the scanners and the
  visitors behind one IP address would share. So do the routes that take a payment provider's notifications, which a
  provider sends for every convention from a few IP addresses: they count against the
  client IP address under a limit of their own, and so does the frontends' tunnel to the error
  tracker. The counters live in the memory of each API process.
- A log line written on purpose names no token, password or email address; an unexpected error is
  logged whole, never sent in the body. A warning about an error a request ended with names the
  request's method and path, never its query.
- **An unexpected error also goes to the error tracker** under its method and path, with its stack
  and the commit of the release, and nothing else of the request: no body, cookie, header, query or
  user. Every event passes one scrubber, `scrubEvent`, which also takes email addresses, tokens and
  secrets, the query of an address and the values of a failed or refused query out of its text, caps
  the length of every string it reads, and the SDK runs no instrumentation beside it
  ([0193](adr/0193-track-errors-with-bugsink-in-the-cluster.md)).
- A token that opens anything travels after the `#` of a link, in a header or in the body of a
  request, never in a path or a query, which production's ingress keeps in its access log. A page
  reads its token from after the `#` alone, and drops it from the address once it no longer needs
  it there. The `code` of a Google sign-in is the one exception, useless without the PKCE verifier
  ([0152](adr/0152-carry-a-token-after-the-hash-never-in-a-path-or-a-query.md)).
- A transaction Postgres ends for another to go on, the victim of a deadlock or one it could not
  serialise, is no unexpected error on any route: all of it is rolled back, the answer is `503`
  `request.busy` with `Retry-After`, as for a write that waited too long for its tenant, and the
  log gets a warning that names the error, never the query.

| Status | Meaning                                                                                                                                     | Default code                                                 |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `400`  | validation; `params.field` names the field                                                                                                  | `request.invalid`                                            |
| `401`  | no valid session; a stale sign-in, `aal1` and Supabase Auth's refusals have their own                                                       | `session.invalid`                                            |
| `403`  | insufficient permission; anti-escalation, `Origin` and a suspended tenant have their own                                                    | `permission.denied`                                          |
| `404`  | absent or of another tenant                                                                                                                 | `request.not-found`                                          |
| `409`  | an invariant or unique constraint, by constraint name; an owner's files over its limit                                                      | always specific                                              |
| `410`  | an invitation expired, or one its sender may no longer send, withdrawn, sent again or cleared                                               | `invitation.expired`, `invitation.revoked`                   |
| `413`  | a file over its kind's limit, or an image over 50 megapixels                                                                                | `file.too-large`                                             |
| `415`  | a body that is not JSON, or a compressed body                                                                                               | `request.invalid`                                            |
| `422`  | a file whose content is not what its type says, or not of its kind's types; credentials a payment provider refuses                          | `file.type-refused`, `provider.credentials-refused`          |
| `429`  | rate limit, with `Retry-After`                                                                                                              | `request.rate-limited`                                       |
| `500`  | unexpected; no details in the body                                                                                                          | `server.error`                                               |
| `503`  | a write waiting too long, or ended by Postgres for another to go on; Supabase Auth, the bucket, imgproxy or a payment provider out of reach | `request.busy`, `server.unavailable`, `provider.unavailable` |

## Frontends

- **Feature based.** `src/app` (router, providers), `src/features/<feature>`, whose `index.ts` is all
  others may import, and `src/shared`, which imports no feature; the `react` ESLint preset
  ([react.js](../packages/eslint-config/react.js)) enforces it. Routes stay thin; network traffic
  goes only through a feature's `api/`.
- Every page calls `usePageTitle` before its first `return`, naming the page, then its edition or
  convention, as the tab title and the panel's breadcrumb show them; `src/app/pages.test.ts`
  enforces it.
- **The portal's document comes with the head of the page asked for**: the title the page gives
  itself, a description, the page's own URL and what the preview of a shared link reads, in the
  convention's language on a convention's pages and in the default one elsewhere; a URL
  nothing is at answers 404. A page that shows a stranger nothing asks search engines to leave it
  out there, and is named in the default language with no read of the API, under a convention's
  URL too. `src/server` of the portal makes the head, in a process beside the portal
  that its web server asks for every URL that is no built file. That process reads the API's
  public routes alone, with no session and no secret, so the head of a URL is the same for
  every visitor, and it fails open: a page whose head cannot be made gets the plain one, and the
  web server answers the plain document when the process does not. An edition or a shop its orgs
  see before it is public keeps the head of a page not there; the browser then reads the API's
  preview routes with the org's session and shows the page under a notice
  ([0136](adr/0136-let-an-editions-orgs-preview-it-and-its-shop-in-the-portal.md)). The panel is
  built with the portal's URL beside the API's, to link an edition's page and its shop there, and
  the portal with the panel's, to lead an account in the team of a convention to it.
  A route added to the router is
  added to [routes.ts](../apps/portal/src/server/routes.ts), with the messages the page itself
  uses; `src/server/routes.router.test.ts` fails until it is. No module the browser runs imports
  `src/server`, which takes from the portal only modules that run without a browser;
  `src/server/boundary.test.ts` keeps both. The portal drops what the server wrote into the head
  once it shows another page
  ([0091](adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md)).
- Screens are built from shadcn/ui components on Base UI, which the CLI of each application adds to
  its `shared/ui` as it writes them, but for formatting, lint fixes, their own texts moved into
  Lingui macros and the classes the design needs where the tokens cannot say it; an application's
  own compositions of them sit beside them. The date fields alone are React Aria's, styled through
  the same tokens ([0147](adr/0147-enter-a-date-in-react-arias-date-picker-beside-shadcn-ui.md)). The look is the team's own design, held in the tokens
  of `packages/theme/src/theme.css` under shadcn/ui's names, one look for the three applications,
  which each `src/styles.css` imports before what the application lays out on it; a screen is
  styled through them, and what that design looks like is the code's to hold and the team's to
  change. Their fonts are packages served from the application's own origin
  ([0105](adr/0105-build-the-frontends-from-shadcn-ui-with-a-look-the-team-designs-itself.md),
  [0172](adr/0172-keep-the-look-of-the-three-frontends-in-one-theme-package.md)). Its type scale
  is a set of named steps, each a size, a line height and a weight; `cn` resolves in each
  application to the theme's own, which merges those steps as sizes. The theme's test
  fails on a font family a token names that the theme does not load with the Polish letters and on
  a text token under 4.5:1 against its surface in either theme, and each application's
  `src/styles.test.ts` on a class Tailwind cannot build. No image a generative model made enters the product or the repository
  ([PRODUCT.md](PRODUCT.md#8-design-and-public-image)).
- The portal is mobile-first: 360 px first, one column, no horizontal scrolling.
- A picture someone uploaded comes from the API's own URL, in a variant its kind declares, and
  takes its width and height from the API, so that the page keeps its place before it loads. A
  deployed application's content security policy allows pictures from the API alone beside its own.
- A text an organizer wrote that the portal shows formatted goes through `FormattedText` of the
  portal's `shared/ui`, which reads its subset of Markdown into React elements, HTML as the text it
  was typed as, pictures left out and links to http, https and mailto URLs alone; no screen sets
  HTML from a text it was given
  ([0174](adr/0174-write-the-texts-of-the-organizers-in-a-subset-of-markdown.md)).
- The browser holds no session state: no token, no cookie read, the account from `GET /me`. A `401`
  brings one refresh shared by the tabs; only a refresh answered `401` signs out, `unavailable` never
  does, and `mfa-required` shows no account data. The one token a browser keeps is a scanner's, on
  the panel's `/scanner`: it is no session of an account, is sent with no cookie, and opens the
  scanner's routes alone.
- Nothing of one account outlives it: a sign-out or another account clears caches and permissions in
  every tab, each tenant has its own API client, and a page to return to belongs to the account that
  left it.
- The theme of a signed-in account is its own from `GET /me`, or the system's when it has none; the
  browser keeps only the one a visitor with no account signed in chose, and never an account's
  ([0025](adr/0025-keep-the-theme-on-the-account-and-a-visitors-in-the-browser.md)).
- The API stays the authority: the panel only hides and disables what a member cannot do, and the
  admin application shows an account the admin routes refuse one screen that says why.
- The admin application signs in by email, password and the code alone, and calls nothing the API
  refuses its origin. A call that finds the admin's sign-in too old, 30 minutes, or 5 for the two
  actions that cannot be undone, leads back to sign-in, and the screen opens again afterwards. The
  deletion of a convention is the one modal that asks for more than a press: the convention's
  slug typed in ([0031](adr/0031-suspend-a-tenant-before-deleting-it.md)).
- A write tells its outcome in a notification: a success, a warning for a refusal the member can act
  on, an error for a failure of the service or the network, the last two kept until closed. The
  query client of each application notifies every mutation; beside a form stays only the
  validation of its fields. A plain `403` in the panel ends on the "no permissions" screen, and the
  sign-in flows show their outcome as their next screen
  ([0022](adr/0022-tell-the-outcome-of-every-write-in-a-notification.md)).
- The panel shows a suspended convention as suspended where it lists the member's conventions, and
  inside it only the message that it is suspended, asking the API nothing; a `403`
  `tenant.suspended` under an open page has the memberships read again, so the page gives way to
  that message.
- An action no screen can undo, such as a deletion, a removal from the team or turning two-factor
  authentication off, asks first in a modal that names what goes, says what goes with it and that
  it cannot be undone; only the modal's own button acts. A change the same screen reverses asks
  nothing ([0023](adr/0023-ask-in-a-modal-before-an-action-that-cannot-be-undone.md)).
- An entity, anything a list holds with an identity of its own, is added and changed on pages of
  its own: a new one at `new` under the URL of its list, an existing one at its id there. The
  list holds the links to those pages and never a form; a page links back, and after adding or
  deleting leads to the entity's own page or to the list. What the list reverses by itself stays in
  the row: moving it, hiding it, ending a discount code. A part saved with its entity, such as a
  price tier, a variant or a speaker, stays in that entity's form; `src/app/pages.test.ts` of the
  panel refuses a mutation that creates an entity outside a page routed at `new` and an entity's
  form outside such a page and the entity's own, and that of the admin application the first
  ([0066](adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md)).
- A wait shows the skeleton of what comes, in its place, through the `Loading` of `shared/ui` and
  the shapes of `shared/ui` or, for content of a feature's own, of that feature; what the page knows
  before its data, such as its title, is drawn for real. One status stands per wait, however the
  shapes nest, and the blocks are hidden from assistive technology and take no focus. The blocks of
  a first wait appear after a short delay, at once when the wait follows another; under reduced
  motion the delay holds and they appear and stand without moving. A slot that nearly always fills
  shows a skeleton with no status of its own, and one that usually ends empty shows nothing
  ([0156](adr/0156-show-a-wait-as-a-skeleton-of-what-comes.md)).
- A list of entities is a table, a row an entity, and a row whose entity has a page of its own
  opens that page from anywhere in it: the row is the `LinkRow` of `shared/ui` and the entity's
  name in it a `RowLink`, which stays the way a keyboard and a screen reader reach the page. A
  control inside the row keeps its own press; `src/app/tables.test.ts` of the panel and of the
  admin application refuses a plain link in a table cell
  ([0067](adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md)).
- A date, a time of a day or both are entered in the segments of React Aria's date picker, in the
  order and on the 24-hour clock of the interface language, or picked from its calendar, which
  opens on the convention's day and holds the time below it: the `DateField` and `DateTimeField` of `shared/ui`, never the
  browser's own date and time fields. A date pasted whole fills every segment. They hold the
  convention's wall time as the browser's fields held it, and follow a disabled fieldset as those
  fields do; `src/app/date-fields.test.ts` of the panel refuses a browser's own one
  ([0147](adr/0147-enter-a-date-in-react-arias-date-picker-beside-shadcn-ui.md)).
- A tracker, anything the portal does not strictly need (analytics, a pixel, an embed, a script,
  stylesheet or font from another origin, its cookies), is an entry of the consent feature's
  `TRACKERS`, started by that feature alone after the visitor allowed its category. Only it creates
  a script or an iframe; no `index.html` or stylesheet loads anything from another origin, and the
  panel and the admin application hold no tracker; `src/app/third-party.test.ts` of each
  application enforces it
  ([0026](adr/0026-run-a-tracker-only-with-consent-and-none-in-the-panel.md)). The one other
  origin a page asks with no consent is `tiles.openfreemap.org`, for the tiles of the maps of the
  portal and the panel, which their Content-Security-Policy admits and the admin application's
  does not ([0129](adr/0129-draw-the-maps-of-the-portal-and-the-panel-on-openfreemaps-tiles.md)).
- An error is no tracker: a production build of each application reports what nothing caught and
  what a screen threw, which the root route's error view shows in the page's place, to the API's
  tunnel alone, never to the tracker's address, with no trail of what came before, no page address
  and nothing of the account ([0194](adr/0194-send-the-frontends-errors-through-a-tunnel-on-the-api.md)).
  The build writes a debug ID into each bundle and its source map and sends nothing to Sentry; no
  application serves a map, which reaches the tracker from inside the cluster
  ([0196](adr/0196-upload-the-frontends-source-maps-from-inside-the-cluster.md)).

## Localization

- Lingui, English source messages as their own identifiers; `en` and `pl`, `pl` the default, English
  the fallback; a new locale needs no migration
  ([0011](adr/0011-localize-with-lingui-and-return-codes-from-the-api.md)).
- The interface language is the signed-in account's, else the one the visitor chose in the
  browser, else `pl`; no frontend reads the browser's languages. Each frontend sends the language
  on screen to the API as `Accept-Language`
  ([0092](adr/0092-show-polish-until-a-language-is-chosen.md)).
- Every user-facing string sits in a macro, plurals in `plural`, its `pl` translation in the same
  commit; `pnpm i18n:check` fails on drift or a missing one.
- The legal documents of OPOS, the platform's terms and the privacy policy, are the exception: each
  is one Markdown file in Polish, which binds, shown whole in every interface language under a
  summary in plain language, which binds nothing and sits in macros like any other screen
  ([0201](adr/0201-bind-the-legal-documents-in-polish-under-a-summary-in-plain-language.md)).
- Every [glossary](PRODUCT.md#3-glossary) term has one rendering per locale:
  [glossary.ts](../packages/i18n/src/glossary.ts) declares it with the context `glossary`, the `pl`
  catalog of `packages/i18n` holds its Polish rendering, and every message reuses it. A new term
  enters glossary.ts before its first use in the interface.
- The API returns codes, never sentences, and renders emails in the recipient's language. The one
  sentence it passes on is a payment provider's own, as its module gives it in each language it
  has: the wording of the provider's consent, and where the money of a payment is. An email about
  a takedown quotes the admin's sentence for the account as it was written, marked as a quote.
- An account is named to everyone by `publicName` of [names.ts](../packages/i18n/src/names.ts)
  alone: it shows the public name as the account typed it and names an account with none "Anon".
  No read that answers the public selects the first or the last name: the role that reads a
  published profile cannot read them, and the programme, read in the tenant transaction, selects
  the public name alone
  ([0116](adr/0116-name-an-account-to-everyone-by-a-name-it-types.md)).
- Dates go through `Intl` with an explicit time zone: a tenant's dates, programme times included,
  in the tenant's `timezone`, never the browser's; a date with no tenant, such as an invitation's
  expiry, in the browser's. Numbers go through `Intl.NumberFormat`, money in minor units with its
  currency.
- A date field of the panel writes its segments as React Aria's `pl-PL` and `en-GB` do, whose own
  translations name the segments and announce the calendar's days; the buttons of the field and of
  its calendar's months and the label of the time below it are the panel's messages, and the day
  the calendar marks as today is the convention's ([0147](adr/0147-enter-a-date-in-react-arias-date-picker-beside-shadcn-ui.md)).
- Tenant content is single-language data outside Lingui.

## Environments

|             | Local                   | Dev                                       | Production                                                    |
| ----------- | ----------------------- | ----------------------------------------- | ------------------------------------------------------------- |
| `OPOS_ENV`  | `local`                 | `dev`                                     | `production`                                                  |
| Supabase    | the CLI's local stack   | a Free project of its own                 | a Free project of its own, `eu-central-1`, until it needs Pro |
| Domains     | `*.opos.localhost`      | `dev.opos.land`, in a DNS zone of its own | `opos.land`                                                   |
| Hosting     | the developer's machine | a k3s VM on the team's Proxmox server     | a Kapsule cluster of its own, two nodes                       |
| Deployed by | the developer           | a push to `develop`, through Argo CD      | a push to `main`, after a reviewer, through Argo CD           |

- `OPOS_ENV` is the one switch between environments; a fake payment provider is loaded on each,
  on production for the test account alone ([0137](adr/0137-test-a-shop-through-a-test-account-that-takes-no-money.md)). Each environment has a bucket of its own, Dev's holding demo files, in a Scaleway project
  that holds it alone, so that the API's key opens it and nothing else, and its deployment runs
  imgproxy beside the API
  ([0069](adr/0069-keep-an-environments-uploaded-files-in-a-scaleway-project-of-their-own.md));
  the local stack and CI run Versity Gateway as the bucket and imgproxy in containers beside
  Supabase's, which
  `pnpm stack:init` and `pnpm stack:up` start ([compose.yaml](../infra/local/compose.yaml)). Mailpit takes the mail of `local` and `dev`, so neither sends to anyone; production sends
  through Scaleway's Transactional Email, from its own domain
  ([0121](adr/0121-keep-every-secret-in-scaleway-secret-manager-and-read-productions-into-its-cluster-through-external-secrets.md)).
- Dev runs as a tenant of a k3s cluster in a VM on the team's Proxmox server. The cluster, its
  ingress controller, cert-manager, External Secrets and Argo CD serve its other tenants too and
  belong to the repository that manages it: OPOS installs no chart there and writes only its own
  objects. Dev's workloads are production's manifests through an overlay of Dev's that names every
  way Dev differs. Its Kubernetes API is
  never exposed: an operator reaches it through an SSH tunnel through the server, which the
  `deploy:*` and `tool:*` commands open
  ([0158](adr/0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md)). Production runs in a Kapsule cluster of its own: two nodes behind a load
  balancer and two replicas of every service but the error tracker, one on each node, so a node
  lost leaves every host answering. It never shares a server with Dev
  ([0119](adr/0119-host-production-on-kapsule-with-the-shared-control-plane-and-two-nodes-behind-a-load-balancer.md)).
- Production is watched from outside its provider: Gatus in Dev's cluster probes its hosts and
  takes a heartbeat that production's Cockpit pushes about every two minutes, and production's
  Cockpit probes Gatus back, as a warning, since Dev has no availability promise
  ([0192](adr/0192-watch-production-from-outside-with-gatus-on-devs-k3s.md)).
- Each environment runs its own error tracker, Bugsink, in its cluster: one pod, with its database
  on a volume of its own that has no backup, keeping events, the issues left without one and the
  source maps 14 days. No host routes to it; the API, which sends its own errors and forwards the
  frontends', and the Job that uploads the frontends' source maps alone reach it, and an operator
  opens it through the cluster's API. It sets itself up at every start from Secret Manager, with
  one account, the operators', and no other; its alerts reach the operators by mail and, in
  production, in their Discord channel
  ([0193](adr/0193-track-errors-with-bugsink-in-the-cluster.md)).
- Dev's domains sit in a zone delegated from `opos.land`: no credential that changes Dev's
  records reaches production's. Production's OpenTofu writes the records of `opos.land` at
  Cloudflare, none of them proxied, the delegation of `dev` among them
  ([0122](adr/0122-write-the-records-of-opos-land-at-cloudflare-from-productions-opentofu.md)).
  Every address of `opos.land` reaches the operators: Cloudflare's Email Routing hands its mail to
  a Worker that forwards it to each of their addresses, which a secret holds and the repository
  never names
  ([0198](adr/0198-route-every-address-of-opos-land-to-the-operators-through-an-email-worker.md)).
- Every name under `opos.land`, Dev's included, serves https alone with a valid certificate: every
  host answers with HSTS that includes the subdomains. Production's ingress controller writes the
  security headers of every host over the workloads', and the frontends send the same on Dev
  ([0131](adr/0131-add-the-security-headers-of-every-host-at-productions-ingress-controller.md)).
- A working checkout never points at Dev or production: no `supabase link`, remote URL, project
  reference or token in a `.env` or `mise.local.toml`. The `db:*` scripts, the seed and the schema
  tests refuse a remote host unless `OPOS_ENV` names its environment
  ([migration-url.ts](../packages/db/src/migration-url.ts)).
- The infrastructure of Dev and production changes only through the `deploy:*` commands, which
  apply the OpenTofu units from an operator's machine, under their own identity; no workflow runs
  them, and an agent never runs one that applies, destroys, imports, sets a secret, or grants or
  takes away the admin role
  ([0035](adr/0035-describe-the-infrastructure-in-opentofu-units-run-by-terragrunt.md)). What
  runs in OPOS's namespace of a cluster is what `infra/k8s` describes at the commit its release
  branch names, `release/dev` or `release/production`, and Argo CD alone applies it, but for the Job of
  `deploy:admin:grant` and `deploy:admin:revoke`, which runs the admin's script in the pod of the
  database steps and is deleted once it ends; production's add-ons are the units', Dev's the
  cluster's
  ([0120](adr/0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md)).
  Each application Argo CD applies names a project of the cluster-config unit that bounds it: the
  root application writes applications into Argo CD's namespace alone, and a release applies into
  OPOS's namespace alone the namespaced kinds its project lists, none of them granting rights. In
  production, whose Argo CD is OPOS's own, the `default` project admits nothing; Dev's shared
  Argo CD keeps its own. A kind a manifest adds is added to the release's project in the same
  change
  ([0151](adr/0151-confine-what-argo-cd-applies-to-a-project-of-each-application.md)).
  Production's namespace for OPOS is the `cluster-addons` unit's, and Kubernetes admits there only
  a pod that meets Pod Security's `restricted` level, pinned to the cluster's minor version; the
  manifests of production meet it in CI
  ([0171](adr/0171-enforce-restricted-pod-security-on-production-workloads.md)).
- A release comes from CI, which never reaches a cluster. Once the checks of a push to `develop`
  passed, CI builds every image of the commit, pushes it to Dev's registry and writes the commit
  into `release/dev`, with the token of a job that builds nothing; Argo CD then runs the database
  steps and rolls the release out
  ([0159](adr/0159-release-dev-as-images-of-ci-that-argo-cd-deploys-from-release-dev.md)). Started
  by hand, the `release-dev` workflow releases the head of `develop` the same way, once CI's checks
  of its push passed, and no other commit. Argo CD does not try again a commit whose sync failed: a
  release started by hand names its run in the application it writes, so Argo CD syncs that commit
  again once what refused it is fixed. Once the checks of a push to `main` passed and a reviewer of the
  GitHub environment `production` approved, CI builds every image of the commit, pushes it to
  production's registry and writes the commit into `release/production`. Argo CD then dumps the
  database, runs the database steps and rolls the release out. A migration keeps the release still
  running working, and a rollback writes an earlier released commit
  ([0120](adr/0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md)).
  A push to `main` whose merge holds exactly the tree of the head of `develop` it brought, whose own
  push passed the same checks, skips them and goes to the reviewer at once
  ([0126](adr/0126-release-a-merge-of-develop-on-the-checks-its-push-to-develop-passed.md)).
  Once production runs a commit, CI names it a GitHub release, the latest, tagged with its day in
  UTC (`2026.12.05`, then `2026.12.05.2`); a commit released before is its earlier release again
  ([0123](adr/0123-name-each-release-of-production-with-a-tag-of-its-day.md)).
- Secrets belong to one environment each and are never committed. A deployed environment keeps each
  in the Secret Manager of its own Scaleway project. An operator signs in with a key of their own
  that expires the same day. OpenTofu copies what CI uses into GitHub, a value only some branches
  may use into an environment that admits those branches alone; the workloads of Dev and
  production read theirs through External Secrets, each only the values it uses. The store admits
  OPOS's namespace alone, and its key can read only the workload values the administrator allows
  ([0169](adr/0169-limit-external-secrets-to-workload-values.md)). CI reaches Scaleway only to push
  an environment's images, with a key that may do nothing else
  ([0121](adr/0121-keep-every-secret-in-scaleway-secret-manager-and-read-productions-into-its-cluster-through-external-secrets.md)).
- The seed refuses production, and production data never leaves it
  ([PRODUCT.md](PRODUCT.md#10-personal-data-and-privacy)). Dev's overlay runs it on every
  release, in the database steps after the verification and before the API starts, so Dev's demo
  data is the seed's again after each release.
- Supabase Auth settings live in [config.toml](../supabase/config.toml) for the local stack and in
  [infra/modules/supabase](../infra/modules/supabase) for a deployed project, never in a dashboard
  alone; [supabase-auth.test.mjs](../scripts/supabase-auth.test.mjs) keeps the two equal. A deployed
  project is made by hand; OpenTofu changes only what is inside it.

## Tooling and versions

- [mise.toml](../mise.toml) pins Node, the Supabase CLI, gitleaks, the linters and the tools of the
  deploy commands: OpenTofu, Terragrunt and the CLIs of Scaleway and GitHub, and kubectl.
  `packageManager` pins pnpm, `engines` repeats Node and pnpm, and a mismatch aborts the install.
- [mise.lock](../mise.lock) holds every tool's download and its checksum for each platform of
  `lockfile_platforms`, and changes in the same commit as a pin; an install checks the download
  against it, and CI installs from it alone, refusing a tool it does not hold
  ([0077](adr/0077-lock-the-tools-checksums-in-mise-lock.md)).
- A root script is the command, and it runs as `pnpm <name>` without mise. A mise task of the same
  name in [mise-tasks.toml](../mise-tasks.toml) runs it and says what it does, so `mise tasks` lists
  the commands; turbo stays the runner and mise caches nothing. The tasks stay out of `mise.toml`,
  which turbo hashes, and [mise-tasks.test.mjs](../scripts/mise-tasks.test.mjs) keeps both lists
  equal ([0024](adr/0024-list-the-root-commands-as-mise-tasks-that-run-the-pnpm-scripts.md)). A
  command's prefix names what it acts on, `stack` the local stack, `infra` the code in `infra/`
  without a sign-in, `deploy` a deployed environment and `tool` a tool a deployed environment runs,
  opened for an operator with nothing changed, and the command has one name in its root script, its
  task, its script's file, its messages and the documents
  ([0127](adr/0127-name-the-operators-tools-of-a-deployed-environment-with-tool.md)). Every task runs the root
  script of its name and nothing else, so `pnpm <name>` and `mise run <name>` do the same. A task's
  description fits one row of the list; who may run a command and what its flags do are its
  `--help`, which `mise run` hands on to a script that answers it. The
  deploy commands are one Node script tested like the others, driving tools that come from mise; no
  shell script runs on an operator's machine
  ([0070](adr/0070-run-the-deploy-commands-as-node-scripts.md)). `infra:graph` only reads the
  checkout, and `infra:check`, `infra:images` and `infra:lock` only run the tools from mise. A
  command that drives a tool from mise runs as `pnpm <name>` only where mise's tools are on the
  path.
- The infrastructure lives in [infra](../infra/README.md): an environment is one directory with
  one `env.yaml`, its plain settings and the names of its secrets, and nothing else configures it.
  Every provider is pinned to an exact version with its lock file committed, at least 7 days old
  like a dependency; `mise run infra:check` validates every unit without a sign-in.
- `minimumReleaseAge` refuses a version younger than 7 days; an urgent fix is a deliberate
  `minimumReleaseAgeExclude`, a transitive one a scoped `overrides` entry naming the advisory
  ([0015](adr/0015-run-a-pnpm-turborepo-monorepo-with-pinned-tools.md)).
- A dependency patched through `patchedDependencies` of pnpm-workspace.yaml, its patch in
  `patches/`, is pinned to the exact version the patch was made for and moves with it by hand,
  never through Dependabot. postgres-js is, so that a session Postgres ends fails only what ran in
  it ([0177](adr/0177-carry-a-patch-of-postgres-js-pinned-to-an-exact-version.md)), and so that a
  statement Drizzle sends goes in one round trip
  ([0178](adr/0178-send-every-statement-drizzle-sends-in-one-round-trip.md)).
- Every installed dependency, development ones too, comes under a licence of `ALLOWED` in
  [deps-licenses.mjs](../scripts/deps-licenses.mjs), so none asks more of OPOS than its own licence
  allows; a package naming no licence fails. `pnpm deps:licenses` checks it in the `static` job and
  in lefthook `pre-commit` when the lockfile is staged, and a licence enters the list only through a
  decision record ([0088](adr/0088-allow-dependencies-only-under-listed-licences.md)). Beside the
  permissive ones it holds FSL-1.1-Apache-2.0, which forbids only a use competing with its
  licensor's product ([0195](adr/0195-allow-dependencies-under-fsl-1-1-apache-2-0.md)).
- Dependabot ([dependabot.yml](../.github/dependabot.yml)) proposes the updates of the npm
  dependencies, the actions, the compose images and the OpenTofu providers weekly to `develop`, each
  ecosystem waiting the same 7 days as `minimumReleaseAge`; a group gathers only packages that move
  together, never every dependency
  ([0087](adr/0087-propose-version-updates-through-dependabot-after-the-release-age.md)). The tools
  of `mise.toml` and the Dockerfile's base images are moved by hand; a pull request's `check` names
  the tools with a release past the same 7 days in one warning, which fails nothing.
- The shadcn/ui CLI and its agent skill run the version an application pins, as
  `pnpm --dir apps/<app> exec shadcn`, never `npx shadcn@latest` or `pnpm dlx`, which pass
  `minimumReleaseAge` by; the CLI's MCP server is not used
  ([0021](adr/0021-run-the-shadcn-skill-through-the-pinned-cli.md)).
- turbo ([turbo.json](../turbo.json)) declares only what a rule needs: catalogs compile before
  `local:start`, `build` and `test`; side effects such as `db:*` are never cached; runtime
  variables stay out of the hash; the schema and API suites never share the stack at once.
- No `.env` at the root: each application, `packages/db` and `supabase/` keep their own beside a
  committed `.env.example` naming every variable, secrets empty; `pnpm stack:init` fills them, and
  the API validates its own on start ([env.ts](../apps/api/src/config/env.ts)).
- The local stack publishes its ports on every interface: bind the container engine to `127.0.0.1`.

## Tests

Where a test sits is in [AGENTS.md](../AGENTS.md#tests-first), and why it comes first in
[0018](adr/0018-start-every-change-of-code-with-its-test.md). Integration tests run on the local
stack and mock neither the database nor Supabase Auth. They cover the permission matrix (every
contract route against every actor, an unlisted route failing the suite; every admin route against
every way of not being an admin); RLS on every covered
table, the covered tables equal to the catalog's, and each `db:verify` rule broken once; the
invariants under concurrency; anti-escalation and every write route judging its actor again under
the lock; sessions (refused tokens, cookies, `Origin`, the password after confirmation, `aal2` on
every route); the public routes, rate limits, CORS and catalogs. In e2e the main flows run through
the three frontends, the portal's on a mobile viewport, each scenario checking the BFF boundary.

The seed follows the schema and is idempotent: [seed.test.ts](../packages/db/test/seed.test.ts)
fails when a second run changes a row count. Tests share no data: an e2e scenario makes its own
tenant and accounts and only reads the seed. A test tenant's slug carries its suite's prefix, and
before a local run each suite frees the retired slugs of its own prefixes that are older than any
test
([0186](adr/0186-free-the-retired-slugs-of-the-test-tenants-before-a-local-run.md)).

## CI

[ci.yml](../.github/workflows/ci.yml) runs on every PR and every push to `develop` and `main`, in
five jobs: `static` (what needs neither the stack nor a build: the dependencies' licences, format,
the tests of the scripts and of `.claude`, the doc links, the tests-first, migration and catalog
checks), `check` (typecheck, lint, the tests but the frontends', the database checks, the BFF
boundary over the built bundles), `frontend` (the tests of the panel, the portal and the admin application, on a runner
without the stack, which leaves its cores to the API tests;
[0089](adr/0089-test-the-frontends-in-a-ci-job-of-their-own.md)), `e2e`, and `secrets` (gitleaks over the
whole history of the checked commit, a PR's merge or a push, and over no other branch; `pnpm audit`
on high advisories). lefthook `pre-commit` runs the same gitleaks over the staged changes, so a
secret is stopped before it enters a commit
([0078](adr/0078-scan-the-staged-changes-for-secrets-before-a-commit.md)). No scanning service
reads the code: a class of weakness these checks miss gets a test or a lint rule of its own
([0173](adr/0173-leave-snyk-out-of-ci.md)).

- `check`, `frontend`, `e2e` and the build of the images run only once `static` passed, so a
  cheap failure ends a run in about a minute; `secrets` runs beside `static`. lefthook `pre-push`
  runs its jobs cheapest first and stops at the first failure: the tests of the scripts and the
  migration journal before the typecheck and the tests
  ([0154](adr/0154-run-the-checks-that-need-no-stack-in-a-ci-job-the-others-wait-for.md)).
- `e2e` runs on a push to `develop` or `main` always, on Dependabot's PR always, and on a PR into
  `main`; any other PR into `develop` or another branch skips it, and its author runs
  `pnpm test:e2e` locally when the change touches a flow. Dependabot's PR runs every turbo task of
  `check` and `frontend` too, uncached and not only what it affects
  ([0134](adr/0134-run-e2e-only-on-a-push-a-pull-request-into-main-and-dependabots.md)).
  On a PR into `main` it runs only when the change touches a path it reads; one confined to the
  documents, the deployment, the agents' configuration, the other workflows or the tooling scripts
  skips it, which passes its required check. What it does not read is listed in
  [e2e-scope.mjs](../scripts/e2e-scope.mjs), and any path the list does not name runs it
  ([0086](adr/0086-skip-the-e2e-job-on-a-pull-request-it-cannot-fail.md)).
- PRs target `develop`, where CI blocks nothing, and merge by squash. `main` changes only through a
  PR from `develop` with `static`, `check`, `frontend`, `e2e` and `secrets` green, merged with a merge commit, so the next release PR
  shows only what is new ([protect-main.json](../.github/rulesets/protect-main.json),
  [protect-develop.json](../.github/rulesets/protect-develop.json);
  [0017](adr/0017-integrate-on-develop-and-release-through-main.md),
  [0125](adr/0125-merge-a-release-into-main-with-a-merge-commit-and-a-branch-into-develop-by-squash.md)).
  Both commits take the PR's title and description
  ([repository.json](../.github/repository.json)), and the release on GitHub carries the
  description of its merge commit below GitHub's list of the PRs it brings
  ([0175](adr/0175-carry-the-release-pull-requests-notes-into-its-merge-commit-and-release.md)).
- A workflow reads the repository only, pins every action by a full commit hash, and passes
  `${{ github.* }}` to a `run` step only through `env`. The jobs that check a release read the
  repository's Actions runs too, and the report of the weekly check of Stripe below writes its
  issues. Two jobs' own tokens write the repository, each one branch under a
  ruleset that refuses a deletion and a rewrite of it: the job of Dev's release that writes
  `release/dev` and builds nothing
  ([0159](adr/0159-release-dev-as-images-of-ci-that-argo-cd-deploys-from-release-dev.md)), and
  the job of `badges` that writes the README's badges into `badges` from GitHub's API alone,
  running no code of the run that woke it
  ([0163](adr/0163-publish-the-readmes-badges-from-a-workflow-that-writes-the-badges-branch.md)).
  Production's release job writes `release/production` and makes the release's tag as the
  organisation's release App, the one actor their rulesets let past them, with a token it mints
  once the images are pushed
  ([ci-shape.test.mjs](../scripts/ci-shape.test.mjs),
  [0123](adr/0123-name-each-release-of-production-with-a-tag-of-its-day.md),
  [0124](adr/0124-write-productions-release-as-a-github-app-of-the-organisation.md)). The secrets a workflow reads are those
  OpenTofu writes into GitHub, and the only cloud it reaches is the registry of Dev or production,
  from their release jobs, and the Stripe sandbox of CI, from its weekly check
  ([0120](adr/0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md),
  [0121](adr/0121-keep-every-secret-in-scaleway-secret-manager-and-read-productions-into-its-cluster-through-external-secrets.md)).
- turbo's remote cache is written by a run on a push to `develop` or `main` and by an operator's
  machine through `pnpm deploy:cache:run`, which the pre-push hook runs and which falls back to the
  local cache when the operator is signed out; any other run of the repository reads it, and a run
  without its secrets, such as a fork's, works without it. A push, a pull request into `main` and
  Dependabot's take no result from a cache, so what a machine wrote stands in on another pull
  request into `develop` alone. GitHub admits only those two branches to the environment that holds the writing token, the
  artifacts are signed with a key the cache server never holds, and no failure of the cache fails
  a job
  ([0111](adr/0111-let-operators-write-to-the-turborepo-remote-cache-from-their-machines.md)).
- The Stripe module is tested against a stand-in of Stripe's API, and a workflow checks once a
  week, never on a pull request, that Stripe still answers as the module reads: it runs the module's operations in
  a sandbox kept for CI, with a restricted key from an environment that admits `develop` alone,
  and a failure opens an issue, or comments on the one open, from a job that holds no secret and
  writes issues alone. A difference it finds is fixed in the module and the stand-in together
  ([0185](adr/0185-check-stripes-answers-against-a-sandbox-of-ci-weekly.md)).

## Modules waiting for their domain owner

The programme, reviews and attendee registrations get no new code until their domain owner sets
their rules in the module's [spec](specs/README.md)
([PRODUCT.md](PRODUCT.md#7-modules), [0019](adr/0019-documents-hold-rules-the-code-holds-the-rest.md));
the lasting ones land here. The programme built before its owner keeps its routes, its tables and
the `program` level in the API and the database, while the portal and the panel show none of it:
the panel neither shows nor grants `program`, and that level alone opens no edition there
([0133](adr/0133-hide-the-programme-in-the-portal-and-the-panel-until-it-is-rebuilt.md)). The tickets module has its owner's rules and is built one spec at a
time, the [shop's setup](specs/0002-shop-setup.md), the [catalog](specs/0003-catalog.md),
[checkout and orders](specs/0004-checkout-and-orders.md),
[order management](specs/0006-order-management.md) and the [scanner](specs/0007-scanner.md) so
far: what no spec has built yet keeps the
rules below. Any shape keeps tenant tables under RLS, a read across tenants as a new
[cross-tenant query](#tenant-isolation), organizer routes behind the module's permission and the
steps of [adding a feature](#adding-a-feature).

| Module                 | Rules any shape keeps                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| programme              | invariant 8; organizer routes need `program`                                                    |
| reviews                | invariant 8; deleted with the item or the author's account; organizer routes need `program`     |
| tickets                | invariants 9, 10, 15 and 16; organizer routes need `tickets`, the provider configuration `shop` |
| scanner                | invariants 10 and 11                                                                            |
| attendee registrations | invariant 7                                                                                     |

- **Payments.** The money goes to the convention's own provider account
  ([0081](adr/0081-take-ticket-payments-into-the-conventions-account-and-review-one-that-does-not-match.md)).
  Of a payment OPOS keeps what the provider's module gives for the orgs, the amount, the time and
  the provider's number of the transaction, and nothing of a card or a bank account; provider
  credentials are sealed with a key of the API's environment for their tenant, their provider and
  their mode, never returned, logged or read by a route outside the shop permission
  ([0044](adr/0044-seal-payment-provider-credentials-with-a-key-of-the-apis-environment.md)). A
  provider is asked through one port, [payments](../apps/api/src/modules/payments), outside every
  transaction. A notification names its attempt alone, in its URL or, from a provider that tells of
  every payment of an account at one address, in its body, and counts once its signature holds under
  the secret of the attempt's own convention: one whose signature does not hold answers as an
  unknown URL at an attempt's address, and is answered well, changing nothing, at the one address of
  a provider's account, where each endpoint of a shared account receives the others' events
  ([0183](adr/0183-take-payments-through-stripe-beside-przelewy24.md)); one whose convention's
  credentials the API cannot open is refused as unavailable, for the provider to repeat it. A
  confirmation is taken in three steps, a transaction that locks the order and decides, the
  module's call, a transaction that writes the outcome, and the order is paid only in the last
  ([0047](adr/0047-take-a-payment-in-three-steps-around-the-providers-call.md)); a repeat changes
  nothing, and another amount than the total never pays the order. A failure is recorded as its
  notification tells it, unless the notification names the provider's payment: the module then
  reads the failure the payment holds, between two transactions as for a confirmation, a payment
  that moved on since records none, and one the provider did not answer about is refused as
  unavailable, for the provider to repeat it, its attempt keeping the notification's reason only
  while it holds no failure yet
  ([0187](adr/0187-read-a-stripe-failures-reason-from-the-payment.md)). Przelewy24 and Stripe are the
  real providers, loaded everywhere ([0054](adr/0054-take-the-first-payments-through-przelewy24.md),
  [0183](adr/0183-take-payments-through-stripe-beside-przelewy24.md)): their modules hold no table
  and find a payment by the attempt's identifier or by the reference the provider gave its start,
  which the attempt keeps, and nothing of a request or an answer reaches the log but the call and
  the answer's HTTP status, or the code of the error of a call that could not be made, which say why
  credentials were refused or the provider was out of reach. Whether an account takes money decides
  the mode it connects as: the test account takes only one that takes none, the fake provider's or a
  sandbox's, and on production the real account only one that does. A rollback to a release whose
  API has no module of a provider an account uses starts no payment through it, as for a provider
  out of reach, and leaves its notifications unanswered and its attempts waiting: a release with the
  module back while the provider still repeats them, up to three days for Stripe, takes what it
  sends; a payment the API has not confirmed by then is found and settled at the provider by hand.
  An order says whether it is a test order, and every step of its payment reads the account of that
  mode, inside the tenant's
  transaction; the fake provider keeps what it started in a tenant table, so that any process of the
  API answers its pay page. That page finds its attempt as a notification does, by the identifier
  its URL holds, which only the buyer sent there knows; it answers a suspended convention's attempt
  as an unknown URL, and on production a test order's alone
  ([0137](adr/0137-test-a-shop-through-a-test-account-that-takes-no-money.md)).
- **The shop's setup.** What opening a shop asks of the convention, an edition-level route answers
  as a yes or a no alone: the provider account and the seller's details stay behind `shop`,
  until an edition's shop is open and shows its buyers the seller and names the provider, or is
  in test mode, where its orgs with tickets read access are named the test account's provider,
  or is shown under its verification link, which names the provider of the live account, ready or
  not, and never the test account. The edition's preview and its test show those orgs the seller
  as buyers will see it, the shop open or not
  ([0176](adr/0176-show-the-sellers-details-in-the-shops-preview-and-test.md)), and an order but a test order names its seller on its pages, its shop open or not,
  while the seller's details are complete
  ([0029](specs/0029-seller-details-on-the-shops-pages.md)). The
  conditions are read under the tenant's write lock, and every write that would take one away
  from an open shop is refused under the same lock. A published version of a legal document is a
  file for everyone, served by the version's own identifier and bound to the tenant its URL
  names; it is not bound by its edition's publication, since a buyer reads what they accepted.
  An account is ready to sell once its credentials passed the provider's check and, where its
  module asks it, an org with `shop` write access has confirmed that the provider activated it:
  the confirmation is a column beside the account, not part of its sealed credentials, kept when
  credentials of the same account are given again and dropped with another's, and taking it back
  is one more write refused while a shop is open, as any that would take a condition of opening
  away from it ([0182](adr/0182-let-an-org-confirm-that-the-provider-activated-the-account.md)).
  A shop's verification link is issued, read and ended behind `tickets` and asks no provider
  account; it needs the seller's details and the two documents, and ends when the shop opens, so
  a condition that stops holding afterwards leaves it open and the panel warns. It is a table of
  its own under row security, at most one link of a shop standing, and the lookup by hash of
  its token is the only read across tenants it makes
  ([0181](adr/0181-show-a-shop-not-yet-open-to-the-holder-of-a-verification-link.md)).
  The sentence of a consent an order accepted is refused any change, by a code of its own; the
  change locks the consent's row before it reads the orders, so an order that accepts the
  consent at that moment is counted
  ([0094](adr/0094-attest-in-an-order-each-consent-exactly-as-its-buyer-saw-it.md)). A shop is
  closed, testing or open, never testing and open at once. Ending its test, by itself or by
  opening the shop, deletes the edition's test orders in the same transaction: `opos_app` deletes
  an order only while it is a test order, and a QR code only while it carries test orders alone,
  each by a restrictive policy `pnpm db:verify` keeps, and deleting an edition deletes its test
  orders first, by a trigger
  ([0138](adr/0138-delete-a-shops-test-orders-when-its-testing-ends.md)).
- **The catalog.** What an edition sells lies in edition tables behind `tickets`. A list a row
  carries, such as a ticket type's price tiers or an item's option axes, travels with its row as
  a whole. A ticket type has one price at a moment or none: an exclusion constraint keeps its
  tiers apart, and the API refuses them first by a code of its own
  ([0046](adr/0046-keep-the-price-tiers-of-a-ticket-type-apart-with-an-exclusion-constraint.md)).
  The variants of a merchandise item that exist are put as a whole list too. A request that
  names the variants its list was built on, each hidden or shown, is refused by a code of its
  own once the item has others, so a form filled before someone else's change deletes no variant
  of theirs, makes none again and hides or shows none; the panel always names them
  ([0103](adr/0103-refuse-a-list-of-variants-built-on-variants-the-item-no-longer-has.md)).
  A statement by identifier names the parent it acts within, whoever calls it. A change that
  writes several add-ons, a new place or a deletion, first locks the edition's add-ons by
  identifier, as an order locks those of its cart, and a deletion of a merchandise item first
  locks its variants (invariant 9). A picture or a size chart of a merchandise item, and the
  picture of an add-on, is a file for everyone once what it shows is not hidden and its edition
  is published, served under the convention's URL by the identifier its row holds; before
  that the edition's orgs read it through a route of their own, the panel and the portal's
  preview alike, with the session, and the page shows its own copy of the file, which the
  frontends' Content-Security-Policy admits beside the API's files.
- **Partners.** A partner stands in a section of its own edition and keeps its place within that
  section; a section goes with its partners and their logos. A partner's logo is a file for
  everyone on the same terms as an add-on's picture: once the partner is not hidden and its
  edition is published.
- **Questions.** A question stands in its own edition and keeps its place in the edition's one
  list, which closes ranks when one goes; the public read answers the questions a published
  edition shows, and none of a hidden one.
- **The way there.** A travel option and a spot stand in their own edition and keep their places
  in the edition's list of each, which closes ranks when one goes; a route stands on no point,
  and only a stop or a station names lines, which the contract and the database both refuse
  otherwise. The venue is the edition's, written by a route of its own behind the permission of
  the edition's page, which the edition's settings no longer write.
- **Checkout and orders.** A buyer needs no membership: a visitor's routes open the tenant from
  its URL and answer an unpublished edition and a suspended tenant as an unknown URL; an
  account's are tenant routes behind `@InTenant`, which answer an unpublished edition the same
  way and a suspended tenant as every tenant route does. The orgs' preview of an edition and its
  shop is read through tenant routes of its own, each part behind the edition permission that
  holds it in the panel: the shop's offer there holds its catalog whether the shop is open or not,
  made at the moment the org asks for among those it changes at
  ([0164](adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md)), names the seller as buyers
  will see it ([0176](adr/0176-show-the-sellers-details-in-the-shops-preview-and-test.md)) and the provider only
  while it is open, and offers no discount code. What the holder of a verification link reads is
  that same offer at its default moment, through public routes of the link's own that take the
  token in the body of the request and answer a link that does not open, however it stopped, as
  not found, with the seller and the provider of the convention's live account, ready or not,
  named as an open shop names it, no moment to choose and no code: the portal's `/verify` pages
  walk the checkout to the Summary under a notice, with a head that names nothing of the edition
  ([0181](adr/0181-show-a-shop-not-yet-open-to-the-holder-of-a-verification-link.md)). No route
  of the checkout, an org's cart included, places an order or prices a cart outside a published
  edition with an open shop, the holder of a verification link included, and the public routes
  read no session
  ([0136](adr/0136-let-an-editions-orgs-preview-it-and-its-shop-in-the-portal.md)), but for a
  shop in test mode: the account's routes then place and price a test order for an org with
  tickets read access, decided in the handler, the edition published or not, and its result,
  payment, own orders and order link open whether its edition is published or not, for its
  buyer as any order's do, whatever becomes of that org's membership until the test ends
  ([0137](adr/0137-test-a-shop-through-a-test-account-that-takes-no-money.md)). The reads that decide which order a
  buyer opens filter on the tenant themselves. A cart is priced by one function of the
  contract, which the portal runs for the running total and the API for the order
  ([0050](adr/0050-price-a-cart-with-one-function-of-the-contract.md)); an order is placed at
  the total the buyer saw or not at all. That function refuses a cart whose lines come to more
  than an order keeps of an amount, so no quote, order or manual order reaches the database
  with one
  ([0100](adr/0100-refuse-a-cart-whose-lines-come-to-more-than-an-order-keeps.md)). Its request names each consent accepted with the
  version of the document shown beside it, and the API places no order with a version that is
  not the one in force, so that the order keeps what its buyer saw
  ([0094](adr/0094-attest-in-an-order-each-consent-exactly-as-its-buyer-saw-it.md)). The routes
  that open an order without a sign-in take its result token in a header, for 24 hours from its
  placing; the token and an order link are stored as hashes, the QR code of a paid order sealed
  for its own row
  ([0051](adr/0051-keep-an-orders-secrets-as-hashes-and-its-qr-code-sealed.md)). The bot check
  is a proof of work the API issues and the portal solves in the browser, with nothing from
  another origin. It is verified before the order's transaction, and a solution passes once in each process. On
  `local` and `dev` the stand-in token the contract names passes too, and never on production
  ([0190](adr/0190-check-for-bots-with-a-proof-of-work-the-api-issues.md)). An email of an order
  is queued in the transaction of its cause and sent by the outbox
  ([0049](adr/0049-send-the-emails-of-an-order-from-an-outbox-in-the-database.md)). A provider
  account stays as it is while a payment is under way, which is while an order awaits payment
  and, for 24 hours from the end of its hold, while an expired order has a payment attempt its
  provider may still confirm: one nobody confirmed, but for an attempt the provider refused to
  register, the one case in which the account waits for no more than the provider's word. An
  attempt the provider answered about as not paid once the order had expired counts on, since a
  payment booked later is still confirmed. An attempt nobody confirmed of the account's provider
  also keeps the account for 24 hours from its start whatever its order's status, so that the other open session of an order
  another attempt paid is still read with it; a refusal is told from a later question by a mark
  no later than an hour after the start
  ([0189](adr/0189-keep-a-provider-account-for-a-day-from-the-start-of-an-attempt-nobody-confirmed.md)).
  The account is
  not disconnected, and it gives way to new credentials only when they name the same
  account, as its provider's module tells, when the stored ones no longer open, or when the
  provider, asked before the route's transaction, refuses the stored ones
  ([0093](adr/0093-change-a-provider-account-under-a-payment-only-where-the-payment-loses-nothing.md)).
  An order being placed and a change of the account share one lock of the tenant's account. The
  expiry of orders asks the account the convention holds now, and expires an order whose attempt
  that account does not know. A job of its own, which the expiry never waits for, asks the
  provider once more about each payment attempt of an expired order that nobody confirmed, from
  an hour after the end of the hold and for 24 hours from it at most, so that a payment settled
  with its answer lost is found. A payment the provider reports goes through the three steps of
  a confirmation, as a late one; the attempt is marked once the provider answered and is not
  asked about again, and nothing is written before the answer, so no state stands between the
  steps. A provider that did not answer about one attempt of a convention is asked about no
  other of them until the next run, and a run asks a limited number of questions
  ([0104](adr/0104-ask-the-provider-once-more-about-each-payment-attempt-of-an-expired-order.md)).
  The orders awaiting
  payment in an edition are counted for the buyer the request proves: those on the account that
  places the order, or for a visitor those under the email that are on no account, so that an
  order anyone places under an email never counts against its account. Each count runs under a
  lock of that account or that email in the edition, which an order takes after the locks of
  invariant 9
  ([0099](adr/0099-count-an-accounts-unpaid-orders-apart-from-a-visitors-under-its-email.md)).
  The free tickets an account holds in the edition are counted in the same statement under the
  same lock, from the mark each order took when it was priced, since the terms of its discount
  code may change after, and only while the order holds what it took. A late payment and an org
  marking an order paid that gives an order its hold back count them again, under the same locks
  in the same order, before the order takes its free ticket back: those of the account it is on.
  An order of a free ticket is never attached at settlement to the account of its confirmed
  email, so one whose account is gone stays on none and counts against no account
  ([0184](adr/0184-hold-at-most-one-free-ticket-an-account-in-an-edition.md)).
  A request that places an order may carry a placement key, which the portal draws with a
  checkout and sends with every try to place it. The key stands for what the checkout orders:
  the portal draws a new one whenever anything of the checkout but its step changes, so a
  changed checkout places an order of its own. The key is a secret of the buyer's: the order
  keeps its hash, unique in the edition and made with the account that places, so an account's
  key finds that account's order alone. A try whose key placed an order under the same email
  address places nothing and takes nothing again: it is answered with that order and a new
  result token in place of the one before. A key whose order is under another email address, was
  placed at another total or neither awaits payment nor is paid is refused as an invalid field,
  with nothing told of the order. The key is looked up under a lock of its own in the edition,
  the first lock a placing takes, so tries sent together place one order
  ([0102](adr/0102-place-one-order-for-a-checkout-however-often-it-is-sent.md)). The row of the
  order a key placed is locked with that lookup, before any limit, as every change of an order
  locks its row first.
  `opos_app` never updates an order's number, its
  prices or what a line sells, but for a merchandise line's variant
  ([0058](adr/0058-let-the-api-change-the-variant-an-order-line-names.md)).
- **Order management.** Every change an org makes of an order runs under the tenant's write lock
  and locks the order's row first, then the rows that carry the limits its lines touch, in the
  order placing takes them (invariant 9): the order a payment's confirmation takes too. A manual
  order is priced by the contract's one function against the offer the shop would make at that
  moment were it open, and takes the same locks
  ([0055](adr/0055-record-a-sale-made-outside-the-shop-as-a-manual-order.md)). A cancellation and
  a decline change the order alone and ask no provider for anything
  ([0056](adr/0056-cancel-and-decline-an-order-without-returning-money.md)). A changed email
  gives the order a new QR code: the old one is marked replaced once no order carries it, and
  the links sent before are ended. A QR code is searched by its hash, which the panel makes, and
  never travels in a URL
  ([0057](adr/0057-search-an-orders-qr-code-by-a-hash-the-panel-makes.md)). An email of an order
  is queued without a text: the outbox writes it from the order as it stands when it is sent,
  under the lock of the order's row, so each thing an org changes is a kind of email of its own,
  and an email to the buyer queued for an email address the order has left since is withdrawn, never
  sent, whatever it says: that email address gets the notice of the change alone, and an email to the
  orgs is not judged by the order's email address
  ([0101](adr/0101-send-nothing-of-an-order-to-the-address-it-left-or-at-its-old-accounts-asking.md)).
  An email that says the order is paid, with its QR code, is withdrawn too once the order no
  longer is. What a sent email said is kept on its row, a subject and a text written
  apart from the email that goes out, as for an email address with no account: in the convention's
  language and with no way to sign in. It holds neither the QR code nor the token of the order
  link: each is noted for leaving out where the outbox makes it, never by the kind of the email,
  and no read across tenants reaches the text
  ([0068](adr/0068-keep-what-a-sent-email-of-an-order-said-without-what-hands-the-order-over.md)).
  An order's page, the list of an edition's emails and what is kept of an email tell an org
  neither whether an email address has an account nor the email addresses of the orgs an alert went
  to, and no search finds an alert by an email address.
- **Discount codes.** A code's terms never leave the API. The offer names no code: the portal
  asks the quote for the price of the cart with the code a buyer entered, and the API prices it
  with the contract's one function. Every code that cannot be used answers the quote alike
  ([0062](adr/0062-keep-a-discount-codes-terms-in-the-api-and-refuse-every-unusable-code-alike.md)).
  The quote for anyone knows no order, so a "Buy more" cart is priced by the account's own
  quote, a tenant route that asks for no membership: it reads the order added to as placing
  does, locks nothing, and spends the tries of a code as the quote for anyone does
  ([0098](adr/0098-price-a-buy-more-cart-with-its-discount-code-in-the-accounts-own-quote.md)).
  A quote or an order whose code cannot be used counts against a rate limit of its own for the
  client's IP address, and an IP address that limit blocks prices no cart and places no order with a
  code. No more of an IP address's quotes and orders with a code run at once than it has tries
  left, so sending them, one by one or together, is no other way to try codes. A quote or an
  order that uses its code counts against nothing: the buyers behind one IP address use a code as
  often as they buy
  ([0095](adr/0095-count-a-rate-limit-against-what-a-request-proves.md)).
  A code is looked up within the edition the request names. An order names its code, and what
  the code took off is a line of the order below zero, the only one. A use is an order that
  holds: it is counted under the lock of the code's row, the last lock an order takes
  (invariant 9), when an order is placed, when a payment after the hold or an org settling a
  review takes it again, and when an org changes the limit. A change of a code takes the ticket
  types and the add-ons it names before the code's row, as an order does. A code an order names
  is never deleted: the order's foreign key refuses it.
- **Sales reports.** The dashboard of an edition and its lists are read from the orders as they
  are, by queries that lock nothing: a report never slows a sale. What is sold is what "Paid"
  and "Paid - manual" orders hold; what orders awaiting payment and needing review hold is
  counted apart, and no other order counts. A file an org exports is CSV in UTF-8 with a byte
  order mark, its texts quoted and its fields separated by semicolons, named after the edition
  and the list; the API exposes that name to the panel's origin. Its columns are in the language
  the panel shows and sends with its request, a moment in it is in the convention's time zone,
  and an amount is a number to the cent with the decimal mark of that language. A cell that
  begins like a formula is written with a leading apostrophe. A file holds names and email
  addresses: it is written for the org who asked, kept nowhere, and no log holds any of it; the
  lists share a rate limit an account.
- **The pre-edition reminder.** It goes out at 9:00 by the clock of the convention's time zone,
  so many days before the edition's first day in that zone, and on that day alone: a reminder
  missed on its day is not sent late. Its job queues one email a QR code that a paid order still
  carries and notes that the reminder went out in one transaction of the edition's tenant, so it
  is queued whole or not at all, once an edition. The email is written when it is sent, from the
  order as it then stands: it carries the QR code, so it is withdrawn like a confirmation when
  the order has left its email address, and an order canceled since gets none. The reminder of its
  code then goes to the earliest order on the code still paid, if one was paid before the
  reminder went out. A "Buy more" order has no age band: the guardian rules a reminder tells are
  those of the order on its code that holds the ticket.
- **Links and devices.** A link opening an order or a ticket without a sign-in, and a scanner
  device's `Authorization: Bearer` token, carry at least 128 random bits, stored as a hash; their
  lookup returns only the ids that open the tenant context. A device's access ends no later than
  that of the org who enabled it.
- **A shop's verification link** is kept as an order link is: 32 random bytes stored as a hash,
  carried after the `#` of the portal's `/verify` address and in the body of each request, never
  in a path, a query or a log. Its routes name no tenant, and an opening counts against the
  client IP address when the token finds nothing and against the link's own hash when it does.
  The slug `verify` is one no convention takes, and each of its public routes is named in
  `reached` of the portal's origin test
  ([0181](adr/0181-show-a-shop-not-yet-open-to-the-holder-of-a-verification-link.md)).
- **Buyer self-service.** An order link's token travels after the `#` of the portal's URL
  and in the body of a request, never in a path or a query; its routes name no tenant, so every
  read behind them filters on the tenant the link's hash answered
  ([0063](adr/0063-open-an-order-link-by-a-token-after-the-hash-found-across-tenants.md)).
  What a link opens carries no email address and nothing of the ticket holder. An opening counts
  against the link, by the hash of its token, once the token finds its order, and against the
  client IP address when it finds nothing; an IP address out of those is refused before a token is
  looked up, so the buyers behind one IP address each open their own
  ([0095](adr/0095-count-a-rate-limit-against-what-a-request-proves.md)). Asking for a
  fresh link answers alike for any token, and queues one at most once an hour for an order; the
  email that carries it hands the order over, and is withdrawn like a confirmation when the order
  has left its email address. The routes of an account's own orders are tenant routes that ask for no
  membership: their reads filter on the tenant and on the session's account, and another
  account's order is not there. An order's confirmation is sent again at an org's asking alone.
  An order an org moved to another email stays on the account it was on, whose list no longer
  carries its QR code or what is handed out of it, and "Buy more" is refused for it
  ([0101](adr/0101-send-nothing-of-an-order-to-the-address-it-left-or-at-its-old-accounts-asking.md)).
  A "Buy more" order names the account's own paid order of the
  same edition, whose row is locked before any limit, when the order is placed and when a
  payment or an org makes it paid; it is priced by the contract's one function against what that
  order's ticket type offers and what was bought on its QR code, and
  once paid joins the QR code that order then carries, while the two are under one email: an
  order an org moved to another email address is added to no longer, and shares its code with nothing
  its old email address bought
  ([0064](adr/0064-add-to-a-paid-order-with-an-order-of-its-own-on-the-same-qr-code.md)).
- **The scanner.** A phone becomes a scanner by spending a pairing code, which travels in a
  request's body and after the `#` of a link, never in a path or a query; it is then known by its
  token alone ([0059](adr/0059-pair-a-scanner-with-a-code-and-know-it-by-a-token.md)). A guard
  names the scanner before anything of a request is read, and the device is judged at every
  request in its tenant's transaction: revoked, ended, or enabled by an org whose access has
  ended or who no longer writes the tickets of its edition, it opens nothing. A refusal that
  lasts and one that passes are told apart: a scanner that was revoked, has ended, was given a
  new pairing code or whose org left the team answers as a caller with no token does, and the
  phone forgets it; one whose org is in the team and cannot write the tickets of its edition at
  that moment answers that it is stopped, under an error code of its own, and the phone keeps
  its token, which works again once the org can
  ([0096](adr/0096-pair-the-phone-that-opens-a-pairing-link-and-forget-a-scanner-only-on-a-lasting-refusal.md)).
  A scanner's end is a day after the last day of its edition, or the earlier end its org set:
  it is computed from the edition in every query that judges or tells it, never read from the
  scanner's row alone, so a change of an edition's dates writes nothing to its scanners, no role
  changes a scanner's end, and the phone judges none
  ([0097](adr/0097-read-a-scanners-end-from-its-editions-last-day-at-every-check.md)).
  It is judged there by the secret the phone sent, the token or the
  pairing code, which the scanner must still hold: a new pairing code replaces both, and the hash
  that found the scanner across tenants was read a moment before. The guard counts every request
  of a scanner's route: against the scanner its token names, under the limit of the route and
  whatever the body then holds, or against the client IP address when the token names none
  ([0095](adr/0095-count-a-rate-limit-against-what-a-request-proves.md)). An IP address out of
  those refusals is refused, unless its token names a scanner: its tokens are still looked up, a
  few at once
  ([0145](adr/0145-let-a-scanners-token-pass-where-its-address-is-out-of-refusals.md)). An org gives a new pairing
  code only to a scanner that ends no later than its own access, and the scanner answers to that
  org from then on
  ([0146](adr/0146-make-a-scanner-the-orgs-who-gives-it-a-new-pairing-code.md)). A scan reads the orders of the scanner's own edition that the code
  carries, and no email address; a code of another edition is told as such, and nothing of its
  order is read. A hand-out is marked only under the code the scanner read, and names the
  scanner. The list of an edition's scanners tells who enabled each by an email address only to a
  member who may read the team; another org is told its own email address alone, and of any scanner
  whether the org who enabled it writes the tickets, is stopped or has left. QR codes are drawn and read in the browser, and a camera frame never leaves the phone
  ([0060](adr/0060-read-and-draw-qr-codes-in-the-panels-browser.md)).

## Adding a feature

A feature starts from its accepted [spec](specs/README.md), and a decision it makes gets a
[record](adr/README.md). Then the order of work for a tenant table, a route and a screen; skip what
a feature does not need. The discount codes slice is the reference, from its
[privileges migration](../packages/db/drizzle/0051_discount_codes_privileges.sql) to its
[panel feature](../apps/panel/src/features/discounts). **Test first** is the test to change before
the code ([AGENTS.md](../AGENTS.md#tests-first)); **Enforced by** is what refuses a skipped step,
"nothing" meaning the author and the reviewer alone.

| Order | Step                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Test first                                                                                                           | Enforced by                                                                                                                                                                                                                                                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Table in `packages/db/src/schema/<table>.ts` with the columns of `packages/db/src/schema/columns.ts`, exported from `packages/db/src/schema/index.ts`: its own `tenant_id`, a composite foreign key, an index starting with `tenant_id`                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `packages/db/test/rls.test.ts`: `covered`, `populated()`; a foreign parent in `packages/db/test/invariants.test.ts`  | `rls.test.ts` on a table missing from `covered` or its index; the foreign key: `tenant-isolation-reviewer`                                                                                                                                                                |
| 2     | `pnpm db:generate --name=<table>`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | step 1's                                                                                                             | `scripts/check-migrations.mjs` in `pre-push` and CI ([conflicts](#a-migration-applied-or-in-conflict))                                                                                                                                                                    |
| 3     | `db:generate --custom --name=<table>_privileges`, written by hand before it is applied: forced RLS, `tenant_isolation`, revokes, narrowest grants, `<table>_set_updated_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | step 1's                                                                                                             | `pnpm db:verify` in CI; `.claude/hooks/migration-reminder.mjs` reminds; the trigger: nothing                                                                                                                                                                              |
| 4     | New privileges in `appWrites`, `appUpdates` or `globalReads` of `packages/db/src/verify.ts`; `pnpm db:migrate`, `pnpm db:verify`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `rls.test.ts`: each write, `rejects an insert with another tenant id`                                                | `pnpm db:verify`; `rls.test.ts` for `globalReads`                                                                                                                                                                                                                         |
| 5     | Route in `packages/contract/src/<module>.ts` from `packages/contract/src/common.ts`, exported in `packages/contract/src/index.ts`; an error code in `packages/contract/src/errors.ts`, its message in `packages/i18n/src/errors.ts`; a route a screen of the portal calls marked `portal` and named in `reached` of `apps/api/src/common/http/portal-origin.test.ts`                                                                                                                                                                                                                                                                                                                       | `apps/api/test/<module>.test.ts` (`apps/api/test/route-needs.ts` is no test); `packages/contract/src/errors.test.ts` | `packages/contract/src/errors.test.ts` on a code without a message; `apps/api/test/tenant-routes.test.ts`, `apps/api/test/route-requirements.test.ts` on a route not served; `apps/portal/src/app/api-routes.test.ts` on a call of the portal to a route without the mark |
| 6     | The route's need in `tenantRequirements` of `apps/api/test/route-needs.ts` or `publicRoutes` of `route-requirements.test.ts`; a write route in `writes` of `apps/api/test/write-races.ts`, its table in `tenantState` of `apps/api/test/tenants.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                        | the lists are the test                                                                                               | `route-requirements.test.ts` until listed, then every actor; `write-race-demotion.test.ts` for `writes`; `tenantState`: nothing                                                                                                                                           |
| 7     | Module in `apps/api/src/modules/<name>`, registered in `apps/api/src/app.module.ts`: an `@Implement` method per route with `@RequireTenant`, `@RequireEdition` or `@InTenant`, which bring `JwtAuthGuard` (`401` `session.invalid`, `session.mfa-required`) and at `write` the queue and lock; an account route `@UseGuards(JwtAuthGuard)`; a repository on `TenantContextService.tx()`, rows found inside the path's parent; a kind of file in `FILE_KINDS` of `apps/api/src/modules/files/kinds.ts`, with its variants for images, its pointing column in `globalReads` and granted to `opos_app_global` in the feature's migration, and its routes marked `@TakesFile` or `@ServesFile` | `apps/api/test/<module>.test.ts`, with another tenant's and edition's identifiers                                    | `tenant-routes.test.ts`, `route-requirements.test.ts`, `apps/api/test/mfa-guard.test.ts`; `apps/api/test/tenant-filters.test.ts` for a repository that decides access; a forgotten parent: `tenant-isolation-reviewer`                                                    |
| 8     | Rows in `packages/db/src/seed.ts`, then `pnpm db:seed` twice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | any test of `packages/db`                                                                                            | `packages/db/test/seed.test.ts`; a missing seed: nothing                                                                                                                                                                                                                  |
| 9     | Feature in `apps/panel/src/features` or `apps/portal/src/features` with `api/`, `pages/`, `index.ts`, routed in `apps/panel/src/app/router.tsx` or `apps/portal/src/app/router.tsx`; a panel page uses `useCurrentTenant()` and `NoPermissionView`; every page `usePageTitle`; a page needing a session inside `RequireSession`, which answers `mfa-required` and `unavailable`; a new top-level path of the panel or the portal joins `RESERVED_TENANT_SLUGS` of `packages/db/src/schema/tenants.ts`, a migration                                                                                                                                                                         | `apps/panel/src/features/discounts/pages/discount-codes-page.test.tsx` shows the shape                               | ESLint; `src/app/pages.test.ts`; `scripts/bff-boundary.mjs`; `RequireSession` and reserved paths: nothing                                                                                                                                                                 |
| 10    | Strings in Lingui macros, `pnpm i18n:extract`, `pl` in the application's `src/locales/pl.po` (`apps/panel`, `apps/portal`, `apps/admin`); a new term first in `packages/i18n/src/glossary.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | a `packages/i18n` test for the glossary; none for a catalog                                                          | `pnpm i18n:check`; a bare literal: `i18n-reviewer`                                                                                                                                                                                                                        |
| 11    | A scenario in `e2e/specs` for a new flow, on its own rows through `e2e/fixtures/index.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | the scenario                                                                                                         | the `e2e` job; none written: `test-reviewer`                                                                                                                                                                                                                              |
| 12    | The documents, through `docs-sync`, where a rule changed; a record in `docs/adr` for each decision the feature made; the spec marked `Implemented`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | none                                                                                                                 | `.claude/skills/docs-sync/scripts/check-doc-links.mjs`; `.claude/agent-docs.test.mjs` for the shape of records and specs; the truth of the text: nothing                                                                                                                  |
| 13    | `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:scripts`, `pnpm db:verify`, `pnpm i18n:check`, `pnpm format:check`; for the UI `pnpm test:e2e` and a click-through, the portal on a phone viewport; the reviewer agents of AGENTS.md where they apply                                                                                                                                                                                                                                                                                                                                                                                                                               | none                                                                                                                 | the `check`, `frontend` and `e2e` jobs; the agents and the click-through: nothing                                                                                                                                                                                         |

### A migration applied or in conflict

Drizzle applies a migration only when its journal timestamp is newer than the last applied and
compares no text: an edit of an applied migration, before it is merged, takes `pnpm stack:reset`,
`pnpm db:migrate` and `pnpm db:seed`. On a conflict in `packages/db/drizzle/meta/_journal.json`,
take `origin/develop`'s `packages/db/drizzle/meta`, generate yours again under the same names with
the hand-written SQL restored, and run `node scripts/check-migrations.mjs --base origin/develop`.
