# 0162. Let the backup's key read back what it uploads

- Status: Accepted
- Date: 2026-12-11

## Context

The daily archive of the uploaded files streams through `rclone rcat` into an upload in parts
([0144](0144-stream-the-archive-of-the-uploaded-files-into-an-upload-in-parts.md)), with the
backup's key, which only wrote objects into the backups bucket, and rclone told not to read
anything back (`no_head`). rclone heeds `no_head` only for an upload whose size it knows: once an
upload of unknown size is whole, it reads the object back to learn what it stored. The backup's
key was refused that read, so every run failed after the archive was stored, the job retried and
stored a second one, and the alert on a failed job fired every night while the archives were whole.

## Decision

- The backup's key writes objects into the backups bucket and reads them, and nothing more: it
  deletes none and lists no bucket. rclone reads back each archive it uploads and checks it against
  what it sent.
- The backup's dumps and archives are ciphertext to the backups' age public key, and the job never
  holds the identity that opens them, so the read lets the job learn nothing of production it does
  not already reach.

This record supersedes 0144 and keeps every other decision of it.

## Alternatives

- **The size of the archive given to rclone, so that `no_head` holds.** A first pass would measure
  the archive, and the hash rclone checks after a known-size upload in parts reads the object back
  all the same unless the check is turned off: two passes over the files to lose the check.
- **Another uploader that reads nothing back.** One more tool in the backup's image for what one
  permission settles.

## Consequences

- Each archive is checked once stored, as the dumps are not: their upload with `curl` still reads
  nothing back.
- A leaked backup's key reads the backups' ciphertext as well as writing it; it opens nothing
  without the identity, kept outside the cluster.
- The key keeps its secret: its policy changes in place when an operator applies `shared`.
