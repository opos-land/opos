# Dev's copy of production's backups, in Dev's cluster
# (docs/adr/0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md,
# docs/adr/0139-back-up-the-uploaded-files-as-an-encrypted-archive-beside-the-dumps.md,
# docs/specs/0020-production-deployment.md, B2): every hour, each dump and archive of the uploaded
# files the bucket holds that the volume does not, with a key of production's that only reads the
# bucket, whose access key and secret key an operator of both environments enters into Dev's
# secrets: the public repository holds neither. A copy is never changed and never removed because
# the bucket removed it; it goes once it is older than the retention. Both are ciphertext, and no
# key that opens them is in Dev's cluster. Production holds no credential to it. Until enabled is
# set in env.yaml, the unit makes nothing, so Dev's applies go on before production exists.

locals {
  enabled = var.enabled
}

# The namespace is the cluster's managers', who make it and keep it; the unit reads it
data "kubernetes_namespace_v1" "this" {
  count = local.enabled ? 1 : 0

  metadata {
    name = var.namespace
  }
}

# The values pass through this unit's encrypted state on their way to the cluster
data "scaleway_secret_version" "read_access_key" {
  count = local.enabled ? 1 : 0

  project_id  = var.project_id
  region      = var.region
  secret_name = var.read_access_key_secret
  revision    = "latest_enabled"
}

data "scaleway_secret_version" "read_key" {
  count = local.enabled ? 1 : 0

  project_id  = var.project_id
  region      = var.region
  secret_name = var.read_key_secret
  revision    = "latest_enabled"
}

resource "kubernetes_secret_v1" "key" {
  count = local.enabled ? 1 : 0

  metadata {
    name      = "read-key"
    namespace = data.kubernetes_namespace_v1.this[0].metadata[0].name
  }

  data = {
    RCLONE_CONFIG_BACKUPS_ACCESS_KEY_ID     = base64decode(data.scaleway_secret_version.read_access_key[0].data)
    RCLONE_CONFIG_BACKUPS_SECRET_ACCESS_KEY = base64decode(data.scaleway_secret_version.read_key[0].data)
  }
}

# On the node's own disk through k3s's local-path provisioner, which binds it once the pod uses it
resource "kubernetes_persistent_volume_claim_v1" "backups" {
  count = local.enabled ? 1 : 0

  metadata {
    name      = "backups"
    namespace = data.kubernetes_namespace_v1.this[0].metadata[0].name
  }

  spec {
    access_modes = ["ReadWriteOnce"]
    resources {
      requests = { storage = var.volume_size }
    }
  }

  wait_until_bound = false
}

resource "kubernetes_deployment_v1" "pull" {
  count = local.enabled ? 1 : 0

  metadata {
    name      = "pull"
    namespace = data.kubernetes_namespace_v1.this[0].metadata[0].name
  }

  spec {
    replicas = 1

    selector {
      match_labels = { "app.kubernetes.io/name" = "backups-pull" }
    }

    # The volume is the node's: the pull is stopped before its next one starts
    strategy {
      type = "Recreate"
    }

    template {
      metadata {
        labels = { "app.kubernetes.io/name" = "backups-pull" }
        # A new key restarts it
        annotations = {
          "opos.land/key" = sha256(join(",", [
            data.scaleway_secret_version.read_access_key[0].created_at,
            data.scaleway_secret_version.read_key[0].created_at,
          ]))
        }
      }

      spec {
        # The image's own user, rclone, in place of the root it runs as: the copies sit at the
        # volume's top, whose directory local-path makes writable by anyone, so it adds a copy and
        # removes an expired one beside those root wrote
        security_context {
          run_as_non_root = true
          run_as_user     = 1009
          run_as_group    = 1009
          seccomp_profile {
            type = "RuntimeDefault"
          }
        }

        container {
          name    = "pull"
          image   = var.image
          command = ["/bin/sh", "-c"]
          args = [<<-EOT
            while :; do
              rclone copy --immutable --no-update-modtime backups:${var.bucket} /backups || echo 'the pull failed; the next hour tries again'
              find /backups -name '*.age' -mtime +${var.retention_days} -delete
              sleep 3600
            done
          EOT
          ]

          env {
            name  = "RCLONE_CONFIG_BACKUPS_TYPE"
            value = "s3"
          }
          env {
            name  = "RCLONE_CONFIG_BACKUPS_PROVIDER"
            value = "Scaleway"
          }
          env {
            name  = "RCLONE_CONFIG_BACKUPS_ENDPOINT"
            value = trimprefix(var.endpoint, "https://")
          }
          env {
            name  = "RCLONE_CONFIG_BACKUPS_REGION"
            value = var.bucket_region
          }
          env_from {
            secret_ref {
              name = kubernetes_secret_v1.key[0].metadata[0].name
            }
          }

          volume_mount {
            name       = "backups"
            mount_path = "/backups"
          }

          security_context {
            allow_privilege_escalation = false
            run_as_non_root            = true
            capabilities {
              drop = ["ALL"]
            }
          }
        }

        volume {
          name = "backups"
          persistent_volume_claim {
            claim_name = kubernetes_persistent_volume_claim_v1.backups[0].metadata[0].name
          }
        }
      }
    }
  }
}
