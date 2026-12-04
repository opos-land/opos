# 0136. Back up the uploaded files as an encrypted archive beside the dumps

- Status: Accepted
- Date: 2026-12-04

## Context

[0114](0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md) backs up
production's database: an encrypted dump every six hours into the backups bucket, and a copy Dev's
server pulls. The uploaded files are not in it. Their bucket keeps a removed or replaced file's
earlier version for three months
([0041](0041-keep-uploaded-files-in-an-s3-bucket-behind-the-api.md),
[0069](0069-keep-an-environments-uploaded-files-in-a-scaleway-project-of-their-own.md)), which undoes
a deletion but lives in the same bucket, the same project and the same Scaleway account. A locked
or lost account would leave the dumps on Dev's server and no file: every avatar, logo, picture and
document a dump points at would be gone. Dev's server may hold production's data only as
ciphertext it cannot open ([PRODUCT.md 10](../PRODUCT.md#10-personal-data-and-privacy)).

## Decision

- Once a day a job in production's cluster copies the bucket of uploaded files, archives it with
  `tar`, encrypts the archive to the same age public key as the dumps and uploads it into the
  backups bucket, as `<time>-files.tar.age`.
- The job reads the bucket with a key of its own that only reads objects there, not the API's key,
  and writes the backups bucket with the backup's key, which cannot delete. It holds no `postgres`
  password.
- The archive is kept like a dump: three months in the bucket, and three months on Dev's server,
  whose pull copies every object of the backups bucket.
- The restore drill restores the newest archive into the local stack's bucket beside the dump, and
  opens a restored account's picture.

## Alternatives

- **Every six hours, with each dump.** Files change far less often than rows, and each archive is
  the whole bucket: four a day would quadruple the space in the bucket and on Dev's server for little.
- **Copying each file once, encrypted, as it changes.** Less space, but the bucket's three months
  would expire a copy of a file that still exists, the key that writes cannot delete what goes, and
  a restore would have to pick versions; a whole archive a day keeps each backup on its own.
- **rclone's own encryption on Dev's server.** Its key would be on Dev's server, which may hold no
  key that opens production's data.
- **Pulling the files bucket from Dev's server unencrypted.** Production's personal data in clear on
  Dev's server, against [PRODUCT.md 10](../PRODUCT.md#10-personal-data-and-privacy).

## Consequences

- A lost Scaleway account loses at most a day of uploaded files, against six hours of rows: a
  restored row can name a file the newest archive does not hold, and shows it as missing.
- Each archive is the whole bucket, so the bucket and Dev's server hold some ninety of them; the
  space grows with the bucket, and Dev's disk is the first limit.
- The job copies the files into scratch space of a bounded size, holding the files and their
  archive at once; an archive over 5 GB, Scaleway's limit for one upload, fails the job. Either
  outgrown asks for a new decision: a multipart upload, or archives of what changed.
- The archive keeps each file's bytes under its key, not the object's metadata: the API takes a
  file's type from its row, and imgproxy reads a picture's from its bytes.
- The files are plaintext in the pod's scratch space while it runs, in production's cluster alone.
- One more key: the files backup's read key, made by the shared unit and replaced with the others
  of the backups.
- The alert of a late backup covers the archive too, at a day and an hour.
