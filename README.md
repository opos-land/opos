<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg">
  <img src="docs/assets/logo-light.svg" alt="OPOS" width="260">
</picture>

### Fantasy conventions, in one place

A platform for running fantasy conventions: edition pages, ticket sales and entry at the gate.<br>
Free for conventions.

[Website](https://opos.land) · [For organizers](https://opos.land/for-organizers) · [Documentation](#documentation) · [Security](SECURITY.md)

[![ci](https://github.com/opos-land/opos/actions/workflows/ci.yml/badge.svg?branch=develop&event=push)](https://github.com/opos-land/opos/actions/workflows/ci.yml?query=branch%3Adevelop+event%3Apush)
[![dev](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fopos-land%2Fopos%2Fbadges%2Fdev.json)](https://github.com/opos-land/opos/deployments/dev)
[![production](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fopos-land%2Fopos%2Fbadges%2Fproduction.json)](https://github.com/opos-land/opos/releases/latest)
[![dependency updates](https://img.shields.io/github/issues-search/opos-land/opos?query=is%3Apr%20is%3Aopen%20author%3Aapp%2Fdependabot&label=dependency%20updates)](https://github.com/opos-land/opos/pulls/app/dependabot)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/portal-dark.webp">
  <img src="docs/assets/portal-light.webp" alt="The home page of the portal, in Polish, listing the coming editions of two demo conventions">
</picture>

</div>

## What OPOS is

OPOS gives a convention's team one panel to run its editions and ticket sales, and gives attendees
one place to find conventions and buy tickets.

- **It is free for conventions.** OPOS charges no fees.
- **It never holds a convention's money.** Payments go straight to the convention's own Przelewy24
  or Stripe account.
- **It keeps conventions apart.** The organizers of one convention can neither read nor change
  anything in another.

It starts in Poland, in Polish and English. Czechia and Slovakia come next.

## What it does

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/panel-dark.webp">
    <img src="docs/assets/panel-light.webp" alt="The sales report of an edition in the organizer panel, in Polish">
  </picture>
</p>

**For organizers**

- Edition pages with the venue on a map, the way there, partners and answers to common questions
- Ticket types with price tiers, add-ons, merchandise and discount codes
- Orders, sales made outside the shop, and a sales report for each edition
- A team where everyone gets only the access they need, for as long as they need it

**For attendees**

- Every published edition in one list and on one map
- A shop that works on a phone, with the order's QR code sent by email
- One account for every convention, with a public profile for those who want one

**At the gate**

- Tickets checked with a phone, with no account signed in on it

## Project status

OPOS is live at [opos.land](https://opos.land) and still being built.

| Stage         | What it covers                                                                      |
| ------------- | ----------------------------------------------------------------------------------- |
| Works today   | conventions and their teams, edition pages, ticket and merchandise sales, scanners  |
| Being planned | the programme with personal schedules and reviews, attendee registrations           |
| Later         | convention websites on their own domains, exhibitor booths, connections among users |

The full scope is in the [product document](docs/PRODUCT.md#11-mvp-scope-vs-beyond-mvp).

## Run your convention on OPOS

See [what your team and your attendees get](https://opos.land/for-organizers), then write to
[contact@opos.land](mailto:contact@opos.land). We add your convention and its head organizer, who
invites the rest of the team.

## How it is built

A TypeScript monorepo: three React applications, and one API that is their only backend.

```mermaid
graph LR
    portal["Portal<br>attendees"] --> api["API"]
    panel["Panel<br>organizers"] --> api
    admin["Admin<br>platform admins"] --> api
    api --> pg[("Postgres")]
    api --> auth["Supabase Auth"]
    api --> files[("File storage")]
```

| Directory                              | What it holds                                                  |
| -------------------------------------- | -------------------------------------------------------------- |
| [apps/portal](apps/portal)             | the attendees' application                                     |
| [apps/panel](apps/panel)               | the organizers' application, with the ticket scanner           |
| [apps/admin](apps/admin)               | the platform admins' application                               |
| [apps/api](apps/api)                   | the API: NestJS, oRPC and Drizzle                              |
| [packages/contract](packages/contract) | the contract of the API, shared with the applications          |
| [packages/db](packages/db)             | the database schema, its migrations and the demo data          |
| [packages/i18n](packages/i18n)         | languages, formats and shared translations                     |
| [packages/theme](packages/theme)       | the look the three applications share                          |
| [e2e](e2e)                             | end-to-end tests in Playwright                                 |
| [infra](infra/README.md)               | the infrastructure: OpenTofu, Kubernetes and the local storage |

The applications use React, Vite, Tailwind CSS and shadcn/ui.

## Run it locally

You need [mise](https://mise.jdx.dev), which installs the other tools, and Docker.

```bash
git clone https://github.com/opos-land/opos.git
cd opos
mise trust && mise install   # Node, pnpm, the Supabase CLI and the dependencies
pnpm stack:init              # .env files, the database and the file storage
pnpm db:migrate
pnpm db:seed                 # demo conventions and accounts
pnpm local:start
```

`pnpm local:links` prints the address of each application, and `mise tasks` lists every command. To
look around the panel, sign in as `head@convention-a.test` with the password `password123`. The demo
data is in Polish, and so is the interface until you choose English.

## Documentation

| Document                             | What it answers                               |
| ------------------------------------ | --------------------------------------------- |
| [Product](docs/PRODUCT.md)           | what we build, for whom and by which rules    |
| [Architecture](docs/ARCHITECTURE.md) | which rules hold the code together            |
| [Decision records](docs/adr)         | why things are the way they are               |
| [Feature specs](docs/specs)          | how each feature was meant to work when built |
| [AGENTS.md](AGENTS.md)               | how the team and its coding agents work here  |

## Feedback and security

Found a bug or have an idea? [Open an issue](https://github.com/opos-land/opos/issues), in English
or Polish.

OPOS is built by its own team and does not accept code contributions: only the team can open pull
requests. [CONTRIBUTING.md](CONTRIBUTING.md) says how you can help instead.

Please report a vulnerability privately, as [SECURITY.md](SECURITY.md) describes, never in a public
issue.

## License

The source is available to read, but OPOS is not open source. Under the
[PolyForm Internal Use License 1.0.0](LICENSE.md) you may use and modify the software for the
internal business operations of your organization. You may not distribute it, modified or not.

Copyright 2026 [Adrian Wieprzkowicz](https://github.com/Argeento),
[Jakub Neumann](https://github.com/yavi) and [Karol Kempa](https://github.com/kkempa90)
