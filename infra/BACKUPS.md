# Production's backups

Production's own backups and the monthly drill that proves them
([0114](../docs/adr/0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md),
[spec 0017](../docs/specs/0017-production-deployment.md), B1–B4). The steps below run on an
operator's machine, signed in with `mise run deploy:login production`, never by an agent.

| Where                          | What                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| the cluster's `backup` CronJob | an encrypted dump of `public`, `auth` and `drizzle` every six hours, `<time>-scheduled.dump.age` |
| a release's first hook         | the same dump before the database steps, `<time>-release.dump.age`                               |
| `production-opos-land-backups` | the bucket, in a project of its own, each dump kept 90 days                                      |
| Dev's server                   | the `backups-pull` service's volume, a copy of each dump kept 90 days                            |

A dump is encrypted with [age](https://age-encryption.org) to the public key `backups.recipient` of
`infra/live/production/env.yaml`. The identity that opens it is the secret `backups-identity`, kept
also in the operators' password manager, outside Scaleway; it is never in the cluster nor on Dev's
server.

## The key pair, once

On an operator's machine, in a directory that is not the repository:

```sh
age-keygen -o backups-identity.txt
```

1. Write the public key it prints, `age1…`, into `backups.recipient` of
   `infra/live/production/env.yaml`, commit it, and apply `cluster-config`.
2. Enter the identity, the line `AGE-SECRET-KEY-1…`, as the secret:
   `mise run deploy:secret:set production backups-identity`.
3. Store the same line in the operators' password manager.
4. Delete `backups-identity.txt`.

A new key pair is made the same way; the dumps made before it still open with the old identity,
kept in the password manager until the last of them expires.

## Dev's copy

Once `mise run deploy:apply production shared` has made the read key:

1. Write its access key, `service_access_keys["backups-read"]` of
   `mise run deploy:output production shared`, into `backups_pull.read_access_key` of
   `infra/live/dev/env.yaml`.
2. Enter its secret key into Dev's project, by hand from one to the other:
   `mise run deploy:secret:get production backups-read-key`, then
   `mise run deploy:secret:set dev backups-read-key`.
3. `mise run deploy:apply dev backups-pull`. The service pulls every hour; its log says what it
   copied.

## The monthly drill

On a throwaway Instance, never on a developer's machine nor on Dev's server, with Docker and the
repository's tools:

1. Make the Instance in production's project and sign in to it:
   `scw instance server create type=DEV1-M image=debian_bookworm name=restore-drill`.
2. On it, start the local stack: `mise install`, `pnpm stack:init`, `pnpm stack:up`.
3. Fetch the newest dump with the operator's key:
   `scw object` or any S3 client against `s3.fr-par.scw.cloud/production-opos-land-backups`.
4. Open it with the identity, read for this command alone:
   `age --decrypt -i <(mise run deploy:secret:get production backups-identity) -o restored.dump <dump>`.
5. Restore it into the local stack's database:
   `pg_restore --clean --if-exists --no-owner -d postgresql://postgres:postgres@127.0.0.1:54322/postgres restored.dump`.
6. Run `pnpm db:roles`, then `pnpm db:verify`, which must pass.
7. Start the API against the stack and sign in with an account the dump holds.
8. Delete the Instance and every file of the dump:
   `scw instance server terminate <id> with-ip=true with-block=true`.

Write the date and the result into the operators' log. A drill that fails is a backup that does not
work: fix it before the next release.
