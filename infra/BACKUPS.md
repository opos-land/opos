# Production's backups

Production's own backups and the monthly drill that proves them
([0114](../docs/adr/0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md),
[0139](../docs/adr/0139-back-up-the-uploaded-files-as-an-encrypted-archive-beside-the-dumps.md),
[spec 0020](../docs/specs/0020-production-deployment.md), B1–B5). The steps below run on an
operator's machine, signed in with `mise run deploy:login production`, never by an agent.

| Where                                | What                                                                                               |
| ------------------------------------ | -------------------------------------------------------------------------------------------------- |
| the cluster's `backup` CronJob       | an encrypted dump of `public`, `auth` and `drizzle` every six hours, `<time>-scheduled.dump.age`   |
| a release's first hook               | the same dump before the database steps, `<time>-release.dump.age`                                 |
| the cluster's `backup-files` CronJob | an encrypted archive of the bucket of uploaded files once a day, `<time>-files.tar.age`            |
| `production-opos-land-backups`       | the bucket, in a project of its own, each dump and archive kept 90 days                            |
| Dev's server                         | the volume of the `pull` Deployment in Dev's cluster, a copy of each dump and archive kept 90 days |

A dump and an archive are encrypted with [age](https://age-encryption.org) to the public key `backups.recipient` of
`infra/live/production/env.yaml`. The identity that opens them is the secret `backups-identity`, kept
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

Once `mise run deploy:apply production shared` has made the read key, an operator of both
environments enters both of its halves into Dev's secrets; the public repository holds neither:

1. `mise run deploy:apply dev secrets`, which makes the two secrets `backups_pull` names.
2. Enter its access key, `service_access_keys["backups-read"]` of
   `mise run deploy:output production shared`:
   `mise run deploy:secret:set dev backups-read-access-key`.
3. Enter its secret key, by hand from one to the other:
   `mise run deploy:secret:get production backups-read-key`, then
   `mise run deploy:secret:set dev backups-read-key`.
4. `mise run deploy:apply dev backups-pull`, with `backups_pull.enabled` true in
   `infra/live/dev/env.yaml`. The `pull` Deployment of the namespace `backups` pulls every hour;
   its log says what it copied.

A new read key (production's `backups.key_version` raised) is entered the same way, steps 2 to 4.

## The monthly drill

On a throwaway Instance, never on a developer's machine nor on Dev's server, with Docker and the
repository's tools:

1. Make the Instance in production's project and sign in to it:
   `scw instance server create type=DEV1-M image=debian_bookworm name=restore-drill`.
2. On it, start the local stack: `mise install`, `pnpm stack:init`, `pnpm stack:up`.
3. Fetch the newest dump and the newest archive of the files with the operator's key:
   `scw object` or any S3 client against `s3.fr-par.scw.cloud/production-opos-land-backups`.
4. Open the dump with the identity, read for this command alone:
   `age --decrypt -i <(mise run deploy:secret:get production backups-identity) -o restored.dump <dump>`.
5. Restore it into the local stack's database:
   `pg_restore --clean --if-exists --no-owner -d postgresql://postgres:postgres@127.0.0.1:54322/postgres restored.dump`.
6. Open the archive the same way and unpack it:
   `age --decrypt -i <(mise run deploy:secret:get production backups-identity) <archive> | tar -x -C restored-files`
   into an empty `restored-files`.
7. Copy the files into the local stack's bucket, with the bucket's address and key of
   `apps/api/.env`, through any S3 client, such as rclone:
   `rclone copy restored-files ":s3,provider=Other,endpoint='<S3_ENDPOINT>',region=<S3_REGION>:<S3_BUCKET>"`,
   with `RCLONE_S3_ACCESS_KEY_ID` and `RCLONE_S3_SECRET_ACCESS_KEY` set.
8. Run `pnpm db:roles`, then `pnpm db:verify`, which must pass.
9. Start the API against the stack, sign in with an account the dump holds, and open a picture or a
   document it uploaded.
10. Delete the Instance and every file of the dump and the archive:
    `scw instance server terminate <id> with-ip=true with-block=true`.

Write the date and the result into the operators' log. A drill that fails is a backup that does not
work: fix it before the next release.
