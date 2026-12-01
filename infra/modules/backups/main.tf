# Production's backups (docs/adr/0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md,
# docs/specs/0020-production-deployment.md, B1 and B2): private, in the project the bootstrap made
# for it alone, encrypted at rest, each dump kept three months. A dump is ciphertext already; the
# keys that write and read it are the shared unit's.

resource "scaleway_object_bucket" "this" {
  name       = var.bucket
  project_id = var.backups_project_id
  region     = var.region

  # A dump overwritten or removed by a key that writes stays as an earlier version until it
  # expires like the rest
  versioning {
    enabled = true
  }

  lifecycle_rule {
    id      = "kept-three-months"
    enabled = true

    abort_incomplete_multipart_upload_days = 1

    expiration {
      days = var.retention_days
    }

    noncurrent_version_expiration {
      noncurrent_days = var.retention_days
    }
  }

  tags = {
    environment = var.environment
    purpose     = "backups"
  }
}

resource "scaleway_object_bucket_acl" "this" {
  bucket     = scaleway_object_bucket.this.id
  project_id = var.backups_project_id
  region     = var.region
  acl        = "private"
}

# By its name, as in the files module
resource "scaleway_object_bucket_server_side_encryption_configuration" "this" {
  bucket     = scaleway_object_bucket.this.name
  project_id = var.backups_project_id
  region     = var.region

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}
