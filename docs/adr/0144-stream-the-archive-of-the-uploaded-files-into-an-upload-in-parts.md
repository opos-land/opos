# 0144. Stream the archive of the uploaded files into an upload in parts

- Status: Superseded by [0162](0162-let-the-backups-key-read-back-what-it-uploads.md)
- Date: 2026-12-04

## Context

The daily archive of the uploaded files
([0139](0139-back-up-the-uploaded-files-as-an-encrypted-archive-beside-the-dumps.md)) was written
whole into the job's scratch space beside the copy of the bucket, then sent in one upload, which
Scaleway takes up to 5 GB. So the archive stopped for every tenant once the bucket held about half
the scratch space, or 5 GB: one convention may hold 5 GB of files, and the objects of an upload
refused after they were stored counted against no limit until the sweep. 0139 named an upload in
parts as the decision its limits would ask for.

## Decision

- The archive streams from `tar` through `age` into an upload in parts into the backups bucket, as
  it is made: neither the archive nor its size is held anywhere.
- The upload ends only once the archive is whole. Until the archive's status is known its input
  stays open, and a failure of the copy, `tar` or `age` stops the upload before its last part: no
  part of an archive is ever an object, and an unfinished upload goes after a day.
- The copy of an upload the API keeps while imgproxy makes its image is left out of the archive.
- The backup's key writes the backups bucket alone: the upload checks no bucket and reads nothing
  back.

## Alternatives

- **A volume sized for the bucket and its archive, with one upload.** Still bounded by 5 GB.
- **Archives of each owner apart.** A convention's files alone may pass 5 GB, and a restore would
  gather many archives.

## Consequences

- The archive grows with the bucket alone, up to Scaleway's 1000 parts of 64 MiB, some 62 GiB;
  the scratch space still holds the copy of the bucket, so a bucket past it asks for a volume of
  its own, or for archives of what changed.
- The job holds two parts of 64 MiB in memory while it uploads.
- A failed archive leaves no object, and the job fails as before.
