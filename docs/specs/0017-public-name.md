# Public name

- Status: Implemented
- Domain owner: the domain owner of profile ([CONTRIBUTORS.md](../../CONTRIBUTORS.md))
- Decisions: [0116](../adr/0116-name-an-account-to-everyone-by-a-name-it-types.md)

## Goal

An account says how everyone sees it in a field of its own, and its first and last name stay with
the conventions it deals with. The public name of the [public profile](0016-public-profile.md) was
put together from a first name, a nickname and a last name; it becomes one text the account types,
and the first and the last name are no longer shown to everyone. Registration asks for the email
address and the public name alone. It serves step 8 of the MVP flow
([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)): the visitor who registers says how
others will see them, and nothing more.

It changes rules N1-N6, T10 and A5 of the [public profile](0016-public-profile.md); the rest of
that spec holds.

## Business rules

Every rule is the domain owner's.

### The public name

| #   | Rule                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U1  | An account's public name is one text the account types, up to 50 characters, optional. It holds no control character and no character that turns the direction of the text.     |
| U2  | It stands wherever the account is named to everyone, on its profile and, for a speaker, in the programme, exactly as it was typed: nothing is added to it, quoted or reordered. |
| U3  | An account with no public name is shown as "Anon", in the reader's language, a speaker too.                                                                                     |
| U4  | The field asks how the account wants to be seen by everyone, and says where the public name stands.                                                                             |
| U5  | An account with no avatar is shown by the first letters of the first two words of its public name, or by the first letter of "Anon".                                            |

### The first and the last name

| #   | Rule                                                                                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F1  | An account's first and last name stay, each optional, and never stand in its public name or anywhere the account is named to everyone.                                                                       |
| F2  | They are for the conventions: the panel shows an account by its first and last name and its email address, the admin application too, and a checkout fills the ticket holder's name in from them, as before. |
| F4  | The panel shows an account's public name beside its first and last name, among the tenant's members and the speakers of a programme item, so an org sees how a speaker stands in the programme.              |
| F3  | The fields say that only the orgs of the conventions the account buys from or works with, and the admins of OPOS, see them.                                                                                  |

### Registration

| #   | Rule                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| G1  | Registration asks for the email address and the public name, the public name optional. It asks for no first and no last name.              |
| G2  | The account gives its first and last name later, on its own page, when it wants a convention to know them; a checkout asks for the holder. |

### What changes for the accounts there are

| #   | Rule                                                                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | Every account starts with no public name. Its nickname and the order of its name go; its first and last name stay. Until it gives a public name, it is shown as "Anon", a speaker in the programme too. |
| E2  | No email tells the accounts of the change.                                                                                                                                                              |

### Clearing a name

| #   | Rule                                                                                                                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | An admin clears an account's public name with a reason of T3 of the [public profile](0016-public-profile.md), as T10 says there, and the account is shown as "Anon". The first and the last name, never public, stay. |
| C2  | The email of a cleared name says that the public name was cleared.                                                                                                                                                    |

### The glossary

The term **public name** changes its meaning, and keeps its renderings
([PRODUCT.md 3](../PRODUCT.md#3-glossary)):

| Term            | Meaning                                                                |
| --------------- | ---------------------------------------------------------------------- |
| **public name** | the name an account gives itself for everyone to see; "Anon" with none |

## Shape

### Tables

| Table      | Changes                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------ |
| `accounts` | gains `public_name`, empty when not set; loses `nickname` and `name_order`, and their type |

A new user's account takes its public name from the sign-up, cleaned of the characters U1 refuses.
A first and a last name that come with a new user from Google still fill the first and the last
name, and never the public name.

### Database roles

| Role              | On         | May                                                                                       |
| ----------------- | ---------- | ----------------------------------------------------------------------------------------- |
| `opos_app`        | `accounts` | read `public_name`; update it, the first and the last name, as an account changes its own |
| `opos_app_global` | `accounts` | read the identifier and `public_name` alone; no longer the first or the last name         |
| `opos_admin`      | `accounts` | read `public_name`; update `public_name` alone, no longer the first or the last name      |

### Routes

| Route                                                                              | Changes                                                                                  |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `POST /auth/sign-up`                                                               | takes the email address and the public name; no first or last name                       |
| `GET /me`, `PATCH /me`                                                             | the public name in place of the nickname and the order                                   |
| `GET /public/profiles/{profileId}`                                                 | the public name in place of the parts of the name                                        |
| the programme items of a published edition                                         | a speaker is its public name and the identifier of its published profile                 |
| `GET /admin/profiles/{accountId}` and lists                                        | the public name in place of the nickname and the order; the first and the last name stay |
| `POST /admin/accounts/{accountId}/clear-name`                                      | clears the public name alone (C1)                                                        |
| the panel's members of a tenant and of an edition, and a programme item's speakers | gain the public name beside the first and the last name (F4)                             |

### Screens

| Screen           | At          | Holds                                                                                                    |
| ---------------- | ----------- | -------------------------------------------------------------------------------------------------------- |
| registration     | `/register` | the email address and the public name with U4 said beside it                                             |
| the account      | `/account`  | the public name with U4 and how it will be shown; the first and the last name with F3 said beside them   |
| the privacy page | `/privacy`  | that the public name is read by anyone, and the first and the last name by the orgs and the admins alone |

The admin application shows the public name where it showed the parts of the name. The panel shows
it beside the first and the last name in the lists of members and in a programme item's speakers
(F4).

### Seed

Demo accounts with a public name in Polish, one that is a first and a last name, one that is a
nickname, and one with none; demo accounts keep their first and last name.

## Tenant isolation and permissions

- `accounts` stays a global table, limited by privileges
  ([ARCHITECTURE.md, Tenant isolation](../ARCHITECTURE.md#tenant-isolation)).
- `opos_app_global`, which reads a published profile, loses the read of the first and the last
  name. The programme's speakers are read as `opos_app`, which reads every column of `accounts`:
  there the query selects the public name alone, and the contract's schema drops any other field.
- The programme's read of its speakers stays in the tenant transaction, through
  `program_item_speakers`, and selects the public name in place of the parts of the name.
- The panel's reads of an account's first and last name, and now of its public name, stay in the
  tenant transaction, bound to the tenant's members and the speakers of its programme items, as
  before.

## Tests

Integration, in `packages/db/test`:

- The privileges of U1 and of each role on `accounts`, each broken once for `verify`:
  `opos_app_global` reads no first and no last name; `opos_admin` updates no first and no last
  name.
- A public name over 50 characters and an empty one are refused.
- A new user's account takes the public name of its sign-up, cleaned; a name from Google fills
  the first and the last name and leaves the public name empty.
- The seed, run twice, changes no row count.

Integration, in `apps/api/test`:

- `POST /auth/sign-up` with and without a public name, and one with a first name is refused.
- `PATCH /me` sets and clears the public name; each limit of U1 is refused.
- A published profile and the programme answer the public name and no first or last name; a
  speaker with none is listed and named by nothing.
- Clearing a name clears the public name, keeps the first and the last name, and sends its email.
- The panel's members of a tenant and of an edition, and a programme item's speakers, answer the
  public name beside the first and the last name, for the tenant's own accounts alone.

e2e:

1. A visitor registers with an email address and a public name; the account page shows it; the
   account adds its first and last name; its published profile shows the public name alone.
2. The programme shows a speaker by its public name, and one with none as "Anon".

## Out of scope

- Telling the accounts of the change by email (E2).
- Asking an account that has no public name to give one, beyond the account page.
- An org changing an account's public name: only the account and an admin who clears it do.
