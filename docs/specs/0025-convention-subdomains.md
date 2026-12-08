# Convention subdomains

- Status: Draft
- Domain owner: the team for the addresses, the convention's page and the edition's page, part of
  the core; the domain owner of tickets for the shop, its checkout, the return from a payment and
  the shop's emails ([CONTRIBUTORS.md](../../CONTRIBUTORS.md))
- Decisions: none yet; the records this spec needs are listed under [Decisions](#decisions)

## Goal

A convention keeps its own website and links from it to OPOS for its editions and tickets. The
address it links to today, `opos.land/conventions/<convention>/<edition>/shop`, is long and names
OPOS's structure before the convention. Each convention gets a host of its own under the portal's,
`<convention>.opos.land`, and its pages that anyone may open move there:
`<convention>.opos.land/<edition>/shop`. The visitor stays signed in across all of them.

Production is deployed but not yet in use, so the addresses change before anyone links to them. It
serves steps 4 and 5 of the MVP flow ([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)):
anyone finds the edition's page, and a visitor buys tickets.

It changes the addresses of the [edition's page](0014-edition-list-and-edition-page.md), the
[catalog](0003-catalog.md), [checkout](0004-checkout-and-orders.md), the
[organizers' preview](0022-organizers-preview-an-edition-and-its-shop.md) and the
[link previews](0024-link-previews.md). None of their rules change otherwise.

## Business rules

The rules of the shop (T1 to T3) are the domain owner of tickets'; the others are the team's.

### Addresses

| #   | Rule                                                                                                                                                                                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A1  | A convention's host is its slug under the portal's host: `<convention>.opos.land` in production, `<convention>.dev.opos.land` on Dev, `<convention>.opos.localhost` locally.                                                   |
| A2  | On a convention's host, `/` is the convention's page and `/<edition>` the edition's page; the edition's shop, checkout and the result of an order are under `/<edition>/shop`, as they are under the edition's page today.     |
| A3  | The portal's host keeps every page that belongs to no convention: the home page, sign-in, sign-up, confirmation, two-factor authentication, the account, profiles, the order link, privacy, terms and the page for organizers. |
| A4  | The paths under `/conventions` on the portal's host are no more.                                                                                                                                                               |
| A5  | Any other host under the portal's host, a suspended convention's, a reserved word and two labels included, answers the page of a URL nothing is at, which says so to a search engine too; `www` alone leads elsewhere (A7).    |
| A6  | Changing a convention's slug moves its host; the old host answers as A5, as an old URL does today ([PRODUCT.md 6](../PRODUCT.md#6-urls-and-domains)).                                                                          |
| A7  | `www.opos.land` leads to `opos.land`.                                                                                                                                                                                          |
| A8  | The portal's home page leads each listed edition to its page on its convention's host.                                                                                                                                         |

### Slugs

| #   | Rule                                                                                                                                                                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | A convention's slug is a valid host label: 3 to 40 lowercase letters, digits and hyphens, starting and ending with a letter or a digit, and with no hyphen as both its third and fourth character, which marks an encoded name (`xn--`). |
| S2  | A convention's slug is never a name the platform's zones hold, nor a name domains commonly give a service, an environment or mail: the reserved words are listed under [Database](#database).                                            |
| S3  | An edition's slug is never a path the portal's server answers itself at the root of a host: `assets` and `healthz`.                                                                                                                      |

### Sessions and sign-in

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Z1  | One session covers the portal's host and every convention's host: signed in on one, the visitor is signed in on all, and signing out on one signs out of all.                                                                                                                                                                                                                                                                                                                         |
| Z2  | Sign-in, sign-up, confirmation and two-factor authentication happen on the portal's host alone, and lead back to the page of the convention's host the visitor came from; checkout keeps what was entered, as C3 of [checkout](0004-checkout-and-orders.md) says. A return carried across an email, after a confirmation or a reset of the password, holds only in the browser that asked for the email; opened elsewhere, the link leads to the account's page on the portal's host. |
| Z3  | The API takes a convention's host as the portal: the portal's cookie pair, CORS with credentials, and the `Origin` of a request that changes state. It takes one label under the portal's host, with the portal's scheme and port, that is the slug of a convention that exists, read through a short cache, and nothing else; a convention's host never takes the panel's or the admin application's cookie pair or routes.                                                          |
| Z4  | A redirect, after sign-in, Google sign-in, confirmation or a payment, leads only to a path of the portal's host or of a convention's host by Z3.                                                                                                                                                                                                                                                                                                                                      |
| Z5  | A convention's host runs the portal's code alone: nothing a tenant writes is served there as HTML, a script or a stylesheet.                                                                                                                                                                                                                                                                                                                                                          |
| Z6  | What a visitor chooses in the browser without an account, its language, theme and privacy settings, is kept for each host apart: each host offers its own privacy settings, and a consent given or withdrawn on one host leaves the others as they are.                                                                                                                                                                                                                               |
| Z7  | Nothing of one account outlives it on any host ([ARCHITECTURE.md, Frontends](../ARCHITECTURE.md#frontends)): a tab that a sign-out, a sign-in or another account on another host left showing the old one finds out when it is shown again and before it acts as the account, and clears its caches, its permissions, its checkout and its page to return to, as after a sign-out on its own host.                                                                                    |

### The shop

| #   | Rule                                                                                                                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | After a payment, the buyer comes back to the result of the order on the convention's host; after paying from the account's orders, to the convention's page.               |
| T2  | The shop's link in the email of an expired order leads to the shop on the convention's host; the sign-in link and the order link of every email stay on the portal's host. |
| T3  | An org previews an unpublished edition and walks its shop's checkout on the convention's host, under the same rules as today.                                              |

### The head and the panel

| #   | Rule                                                                                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H1  | The head of a convention's page, an edition's page and its shop names the page's address on the convention's host as its canonical URL and as the shared link's. |
| H2  | The panel's links to those pages, and the host on the preview of a shared link ([link previews](0024-link-previews.md), N2), name the convention's host.         |

## Shape

### Infrastructure

| Part                 | Production                                                                                                                                                                                                                                                                                                               | Dev                                                     | Local                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ---------------------------------- |
| record               | `*.opos.land`, an A record to the load balancer, written by the `dns` unit                                                                                                                                                                                                                                               | `*.dev.opos.land` in Dev's zone                         | none: `*.localhost` is the machine |
| certificate          | a certificate of its own for `*.opos.land` from Let's Encrypt by the DNS challenge, through an issuer of its own; the four hosts keep theirs by the HTTP challenge; Traefik chooses between the two by the name the browser asks for                                                                                     | as production, by open question 1                       | none: plain `http`                 |
| the challenge        | `_acme-challenge.opos.land` is a CNAME into `acme.opos.land`, a zone of its own delegated from `opos.land`, at Scaleway in a Scaleway project that holds it alone; the issuer follows the CNAME (`cnameStrategy: Follow`) and writes there through Scaleway's webhook for cert-manager, with a key of that project alone | as production                                           |                                    |
| CAA                  | `issue` and `issuewild` bound to cert-manager's ACME account (`accounturi`), and `issuewild` to the DNS challenge (`validationmethods=dns-01`)                                                                                                                                                                           | a CAA record of its own in Dev's zone, for Dev's issuer |                                    |
| routing              | a rule of the ingress for `*.opos.land` to the portal, with the security headers of every host; `www` redirected to the zone; the frontends' server (`infra/docker/Caddyfile`) answers every host already                                                                                                                | as production                                           | Vite's allowed hosts               |
| Supabase Auth's list | unchanged: sign-in stays on the portal's host                                                                                                                                                                                                                                                                            | unchanged                                               | unchanged                          |

The key cert-manager holds writes records in the challenge zone alone: it can have a certificate
issued for a name under `opos.land`, but it moves no host. The CAA record lets no other ACME
account have one issued, so a name left pointing elsewhere, or the load balancer's address in
other hands, gets no certificate for a host under `opos.land`. A name that holds a record of any
type, or a name below it, is not answered by the wildcard record: the four hosts, the delegation
of `dev` and the mail's stay as they are, and a slug equal to such a name would not resolve, which
S2 rules out. A wildcard certificate covers one label: `a.b.opos.land` is no convention's host.
Dev's zone needs its own CAA record, since a name with none takes its parent's.

### Database

One migration:

- the check of a tenant's slug becomes S1; a tenant whose slug breaks it fails the migration,
  renamed by an admin first, and none is renamed silently;
- `RESERVED_TENANT_SLUGS` gains the words of S2 below, in the check of reserved slugs;
- an edition's slug refuses `assets` and `healthz`.

No table, column or privilege is added.

The reserved words of S2 join those of today (`account`, `admin`, `api`, `auth`,
`forgot-password`, `invitation`, `login`, `panel`, `scanner`, `www`). A name of one or two
characters, such as `mx`, `ns` or `qa`, is no slug by S1 already.

| Group                 | Words                                                                                                                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| environments          | `alpha`, `beta`, `canary`, `demo`, `dev`, `develop`, `development`, `local`, `localhost`, `preview`, `prod`, `production`, `sandbox`, `stage`, `staging`, `test`, `testing`, `uat`                                                               |
| the web               | `about`, `app`, `apps`, `assets`, `blog`, `cdn`, `docs`, `download`, `downloads`, `files`, `help`, `img`, `images`, `media`, `news`, `opos`, `portal`, `site`, `static`, `status`, `support`, `upload`, `uploads`, `web`, `www1`, `www2`, `www3` |
| mail                  | `autoconfig`, `autodiscover`, `bounce`, `bounces`, `email`, `imap`, `mail`, `mail1`, `mail2`, `mta`, `mx1`, `mx2`, `newsletter`, `pop`, `pop3`, `postmaster`, `relay`, `smtp`, `webmail`                                                         |
| names and access      | `dns`, `ftp`, `git`, `ns1`, `ns2`, `ns3`, `ns4`, `sftp`, `ssh`, `vpn`                                                                                                                                                                            |
| operations            | `acme`, `argo`, `argocd`, `backup`, `backups`, `cache`, `cache-ro`, `console`, `cpanel`, `dashboard`, `gateway`, `grafana`, `internal`, `intranet`, `logs`, `metrics`, `monitoring`, `proxy`, `registry`, `secure`, `ssl`, `webdisk`, `whm`      |
| accounts and the shop | `accounts`, `identity`, `oauth`, `register`, `shop`, `signin`, `signup`, `sso`, `store`, `tickets`                                                                                                                                               |

### The API

- The `Origin` of a convention's host by Z3 is the portal's in every place an origin chooses the
  application: CORS, the cookie pair, `requireOriginForSession`, `/me`, two-factor authentication.
- Google sign-in keeps the host it returns to with the path in its own cookie, accepts it by Z3
  and leads back there; a failure leads to the portal's sign-in page with that return.
- The return from a payment (T1) and the shop's link (T2) are built for the convention's host
  from `PORTAL_URL` and the slug, by one function every caller uses.
- The confirmation link of the send-email hook stays on the portal's host.

No route is added or changed.

### The portal

- The application reads its host: on a convention's host it routes the pages of A2, with the slug
  from the host; on the portal's host the pages of A3.
- One module builds every address of a convention's page, absolute; a link between hosts is a load
  of the new page.
- A return after sign-in (`redirect`) takes an absolute address on a convention's host by Z3 as
  well as a path of the portal's host.
- The server of the head routes by host: the portal's own host gets the portal's documents, a
  convention's host by Z3 the convention's, and any other host the document of A5 with a `404`.
  It takes from the `Host` header the slug alone; the head's origin stays set by the deployment.
- The server of the head reads no convention for a label that breaks S1 or is reserved, and keeps
  a label the API does not know as unknown for as long as a known one, so that random hosts cost
  the API one read each per cache period.
- The application on any other host shows the page of A5.
- No name at the root of the portal's built output, other than a file with a dot, is a valid
  edition's slug; S3 lists those there are, and a test keeps them in step.
- A tab tells the other tabs of its own host of a change of session, as it does today; a
  `BroadcastChannel` reaches no other host. For Z7, a tab also reads `GET /me` again when it
  becomes visible and before a write that acts as the account, and a different account or none
  clears it as a sign-out does.
- The Content-Security-Policy is unchanged: it names `'self'`, the API and the tiles.

### The panel

`portalUrl` gains the address of a convention's page on its host, which the links to the edition's
page and the shop and the preview of a shared link use.

### Seed

No change: `convention-a`, `convention-b` and `convention-c` keep S1.

## Tenant isolation and permissions

- No table, route or read across tenants is added. The tenant still comes from its slug, now
  carried by the host; the public routes open it as they do.
- The read across tenants of the edition list
  ([0112](../adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md)) does not change: only
  the portal's links to what it returns do.
- The session cookies stay `__Host-` cookies on the API's host. A convention's host is the same
  site as the API's and runs the portal's code alone (Z5), the condition
  [0004](../adr/0004-make-the-api-the-only-backend-with-the-session-in-cookies.md) sets for a
  subdomain. Every host the API takes by Z3 is answered by the portal, since the zone holds no
  record at a name a slug can take (S2).

## Tests

Integration, in `packages/db/test`:

- A tenant's slug with a hyphen at either end, with `--` in its third and fourth characters, and
  each new reserved word, refused on creation and on a new slug; an edition's slug `assets` and
  `healthz` refused.

Integration, in `apps/api/test`:

- The `Origin` `https://convention-a.<portal's host>`: CORS with credentials, the portal's cookie
  pair, a change of state accepted. Refused as no application's: a reserved word, two labels, a
  label breaking S1, another scheme or port, and the portal's host as a suffix of another
  (`convention-a.opos.land.example`).
- Refused as no application's too: the host of a label of S1 that no convention holds, and one of
  a deleted convention.
- `https://panel.<portal's host>` and `https://admin.<portal's host>` still take their own
  application, and a convention's host reaching an admin route answers `403`
  `request.origin-denied`.
- Google sign-in started for a convention's host returns there; started for another host returns
  to the portal's sign-in page.
- The return from a payment and the fake provider's redirect lead to the result on the
  convention's host; the shop's link of the email of an expired order too.
- Two refreshes of one session at once, from the portal's host and a convention's host, leave one
  valid pair ([0141](../adr/0141-act-on-a-session-only-when-its-two-cookies-are-one-session.md)).

Unit tests:

- The portal's routing by host, the return after sign-in by Z4, the module of a convention's
  addresses.
- The head by host: the canonical URL of each page by H1; an unknown and a suspended convention,
  two labels and a reserved word answer A5 with a `404`; a `Host` header with a port or of another
  domain.
- A tab re-reading `GET /me` by Z7: the same account keeps its state, another account or none
  clears it.
- The return after a confirmation by Z2: kept in the browser that asked, lost in another.
- The head server's cache: a label breaking S1 or reserved makes no read; an unknown label makes one
  read per cache period.
- The root names of the portal's built output against S3.
- The panel's `portalUrl` for a convention's host.
- `scripts/k8s.test.mjs`: the ingress's wildcard rule, its certificate and its issuer; every label the
  deployment writes into a zone (the hosts, the delegation, Dev's mail, the turbo cache, the
  challenge zone) is a reserved slug.

End to end, in `e2e`, at `<convention>.opos.localhost`:

- A visitor opens an edition from the portal's home page and lands on its convention's host.
- A buyer walks from the edition's page to the shop and checkout, signs in on the portal's host
  midway, comes back with what was entered, pays and sees the result on the convention's host.
- Signed in on the portal's host, the visitor is signed in on a convention's host, and signing out
  there signs them out of the portal.
- Two tabs open, one on the portal's host and one on a convention's host mid-checkout: signing out
  in one, then signing in as another account, leaves the other showing neither the first account
  nor its checkout once it is shown again, with no reload by hand, and a write it sends acts for
  nobody but the account it then shows.
- An org previews an unpublished edition on its convention's host.
- The head of an edition's page names its convention's host.
- The boundary fixture takes a convention's host as the frame's own origin.

## Out of scope

- A convention's own domain, such as `example-con.pl`: it stays beyond the MVP
  ([PRODUCT.md 11](../PRODUCT.md#11-mvp-scope-vs-beyond-mvp)). Should it be decided, it builds on
  this spec as follows, in a spec of its own:
  - The convention points a name of its domain at its host, `tickets.example-con.pl` by a CNAME
    to `example-con.opos.land`, and the bare domain by an A record to the load balancer; the
    portal routes it as the convention's host, found in a table of verified domains.
  - A TXT record of a token the API gives proves the domain is the convention's before it is
    served, and on every claim, so a CNAME left behind is claimed by no other convention.
  - Each verified domain gets its own certificate by the HTTP challenge from cert-manager. A job
    in the cluster reads the verified domains from the API and applies, or deletes, one
    Certificate and one rule of the ingress for each, with rights to those two kinds alone, in a
    namespace and an Argo CD project of their own or under a record that amends
    [0120](../adr/0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md).
    No step by hand per domain, TLS and the security headers stay at the ingress, the portal holds
    no secret, and cert-manager stays the one issuer.
  - The domain holds no session: it is another site, whose DNS the convention controls, so the
    API never takes it as the portal (Z3) nor sets a cookie for it. A visitor buys there without
    signing in; signing in leads to the portal's host and back to the convention's host under
    `opos.land`.
- Redirects from the old `/conventions` paths: no link to them exists outside Dev.
- Sign-in on a convention's host.
- One language, theme and privacy settings across hosts for a visitor without an account (Z6).
- A convention's website on its host: the CMS.

## Decisions

The PR that builds this spec writes these records, each before the code it governs:

- The convention's pages on a host of its own under the portal's, in place of the paths under
  `/conventions`; it changes [PRODUCT.md 6](../PRODUCT.md#6-urls-and-domains), whose row
  "`<convention>.opos.land`, a custom domain" gives that host to the CMS's website: the host
  becomes the convention's pages, the CMS once built serves on the same host beside them, and the
  custom domain stays beyond the MVP.
- The API takes a convention's host as the portal, and a redirect may lead there; it changes the
  rules "CORS names the applications" and "a redirect leads only to a path of the application
  that started it" of [ARCHITECTURE.md, Sessions and sign-in](../ARCHITECTURE.md#sessions-and-sign-in).
- A wildcard certificate by the DNS challenge, with a key that writes in a challenge zone alone,
  and a CAA record bound to cert-manager's account;
  it supersedes "the cluster holds no DNS credential" of
  [0119](../adr/0119-host-production-on-kapsule-with-the-shared-control-plane-and-two-nodes-behind-a-load-balancer.md).

## Open questions

1. **Dev.** Dev's hosting changes soon, and it gets `*.dev.opos.land` and its certificate as
   production does once it has moved. Until then, does Dev wait, or name the seed's conventions'
   hosts one by one, by the HTTP challenge?
2. **The names the zone holds outside the `dns` unit.** The zone at Cloudflare keeps records the
   unit does not write, such as its own mail. Each name among them not reserved yet becomes a
   reserved word by S2, since a slug equal to it would not resolve; which are they?
