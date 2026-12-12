# Contributors

Who holds each role the documents name. The documents, the records, the specs and the briefs name
roles only; this file alone names the people holding them
([0027](docs/adr/0027-name-the-holders-of-roles-in-contributors-md.md)). A role changes hands here,
in a change of its own.

## Domain owners

Each module's domain owner sets its rules ([PRODUCT.md 7](docs/PRODUCT.md#7-modules)).

| Module                                   | Domain owner        |
| ---------------------------------------- | ------------------- |
| tickets: the shop, payments, the scanner | Jakub Neumann       |
| programme                                | not named           |
| reviews                                  | not named           |
| attendee registrations                   | not named           |
| profile                                  | Adrian Wieprzkowicz |

Open: whether the domain owner of tickets also owns attendee registrations, as far as a paid
ticket makes them ([brief 0001](docs/briefs/0001-convention-shop.md), D15).

## The core and the deployment

The core and the deployment belong to no module; the specs name the team as their owner
([file storage](docs/specs/0012-file-storage.md), [deployment](docs/specs/0015-deployment.md)).

| Part                                                      | Held by                             |
| --------------------------------------------------------- | ----------------------------------- |
| the core's code, file storage and image variants among it | the team, Adrian Wieprzkowicz first |
| the servers and the deployment                            | Jakub Neumann                       |
| the administrator of the Scaleway organisation            | Jakub Neumann                       |

## Vulnerability reports

The reports [SECURITY.md](SECURITY.md) takes in are read and acknowledged within its 3 days, then
carried into internal issues
([0166](docs/adr/0166-take-vulnerability-reports-through-githubs-private-reporting-and-a-mail-address.md)).

| Role                              | Held by             |
| --------------------------------- | ------------------- |
| reading and answering the reports | Adrian Wieprzkowicz |

## Admins

The admins run the platform and set the rules of its administration
([spec](docs/specs/0001-platform-administration.md)).

| Role  | Held by   |
| ----- | --------- |
| admin | not named |
