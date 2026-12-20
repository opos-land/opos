# The build cache of CI in Dev's cluster
# (docs/adr/0037-share-a-turborepo-remote-cache-that-only-develop-and-main-write.md): two instances
# over one volume, in a namespace of their own. Only `cache` can write; `cache-ro` refuses a write
# itself and mounts the volume read-only as well. Who may write is decided by which token a run can
# read, and the tokens live in Secret Manager. The hosts' records are the records unit's.
#
# STORAGE_PATH sits under the home of the image's own user, where the volume is mounted.
# TURBO_REMOTE_CACHE_SIGNATURE_KEY, at any value, makes the server keep each artifact's signature
# beside it. It never checks one: the real key stays with the runs that sign and verify.

locals {
  instances = {
    cache      = { host = var.host_rw, token = "TURBO_TOKEN_RW", read_only = false }
    "cache-ro" = { host = var.host_ro, token = "TURBO_TOKEN_RO", read_only = true }
  }
}

# The namespace is the cluster's managers', who make it and keep it; the unit reads it
data "kubernetes_namespace_v1" "this" {
  metadata {
    name = var.namespace
  }
}

# The values pass through this unit's encrypted state on their way to the cluster
data "scaleway_secret_version" "token_rw" {
  project_id  = var.project_id
  region      = var.region
  secret_name = var.token_rw_secret
  revision    = "latest_enabled"
}

data "scaleway_secret_version" "token_ro" {
  project_id  = var.project_id
  region      = var.region
  secret_name = var.token_ro_secret
  revision    = "latest_enabled"
}

resource "kubernetes_secret_v1" "tokens" {
  metadata {
    name      = "tokens"
    namespace = data.kubernetes_namespace_v1.this.metadata[0].name
  }

  data = {
    TURBO_TOKEN_RW = base64decode(data.scaleway_secret_version.token_rw.data)
    TURBO_TOKEN_RO = base64decode(data.scaleway_secret_version.token_ro.data)
  }
}

# On the node's own disk through k3s's local-path provisioner, which binds it once a pod uses it
resource "kubernetes_persistent_volume_claim_v1" "artifacts" {
  metadata {
    name      = "artifacts"
    namespace = data.kubernetes_namespace_v1.this.metadata[0].name
  }

  spec {
    access_modes = ["ReadWriteOnce"]
    resources {
      requests = { storage = var.volume_size }
    }
  }

  wait_until_bound = false
}

resource "kubernetes_deployment_v1" "this" {
  for_each = local.instances

  metadata {
    name      = each.key
    namespace = data.kubernetes_namespace_v1.this.metadata[0].name
  }

  spec {
    replicas = 1

    selector {
      match_labels = { "app.kubernetes.io/name" = each.key }
    }

    # The volume is the node's: an instance is stopped before its next one starts
    strategy {
      type = "Recreate"
    }

    template {
      metadata {
        labels = { "app.kubernetes.io/name" = each.key }
        # A new token restarts both
        annotations = {
          "opos.land/tokens" = sha256(join(",", [
            data.scaleway_secret_version.token_rw.created_at,
            data.scaleway_secret_version.token_ro.created_at,
          ]))
        }
      }

      spec {
        # The image's own user, app, which owns what the volume holds: a number, so that the kubelet
        # can check it is not root
        security_context {
          run_as_non_root = true
          run_as_user     = 1001
          run_as_group    = 1001
          seccomp_profile {
            type = "RuntimeDefault"
          }
        }

        container {
          name  = each.key
          image = var.image

          port {
            name           = "http"
            container_port = 3000
          }

          env {
            name  = "NODE_ENV"
            value = "production"
          }
          env {
            name  = "PORT"
            value = "3000"
          }
          env {
            name  = "STORAGE_PROVIDER"
            value = "local"
          }
          env {
            name  = "STORAGE_PATH"
            value = "/home/app/artifacts"
          }
          env {
            name  = "STORAGE_PATH_USE_TMP_FOLDER"
            value = "false"
          }
          env {
            name  = "TURBO_REMOTE_CACHE_SIGNATURE_KEY"
            value = "stored-with-its-tag"
          }
          env {
            name = "TURBO_TOKEN"
            value_from {
              secret_key_ref {
                name = kubernetes_secret_v1.tokens.metadata[0].name
                key  = each.value.token
              }
            }
          }
          dynamic "env" {
            for_each = each.value.read_only ? ["true"] : []
            content {
              name  = "READ_ONLY"
              value = env.value
            }
          }

          volume_mount {
            name       = "artifacts"
            mount_path = "/home/app"
            read_only  = each.value.read_only
          }

          readiness_probe {
            http_get {
              path = "/v8/artifacts/status"
              port = "http"
            }
            period_seconds = 30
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
          name = "artifacts"
          persistent_volume_claim {
            claim_name = kubernetes_persistent_volume_claim_v1.artifacts.metadata[0].name
            read_only  = each.value.read_only
          }
        }
      }
    }
  }
}

resource "kubernetes_service_v1" "this" {
  for_each = local.instances

  metadata {
    name      = each.key
    namespace = data.kubernetes_namespace_v1.this.metadata[0].name
  }

  spec {
    selector = { "app.kubernetes.io/name" = each.key }
    port {
      name        = "http"
      port        = 3000
      target_port = "http"
    }
  }
}

# Each host over https alone, with a certificate of the cluster-config unit's issuer
resource "kubernetes_ingress_v1" "this" {
  metadata {
    name      = "cache"
    namespace = data.kubernetes_namespace_v1.this.metadata[0].name
    annotations = {
      "cert-manager.io/cluster-issuer"                   = var.issuer
      "traefik.ingress.kubernetes.io/router.entrypoints" = "websecure"
      "traefik.ingress.kubernetes.io/router.tls"         = "true"
    }
  }

  spec {
    ingress_class_name = var.ingress_class

    tls {
      secret_name = "cache-certificate"
      hosts       = [for instance in local.instances : instance.host]
    }

    dynamic "rule" {
      for_each = local.instances
      content {
        host = rule.value.host
        http {
          path {
            path      = "/"
            path_type = "Prefix"
            backend {
              service {
                name = kubernetes_service_v1.this[rule.key].metadata[0].name
                port {
                  name = "http"
                }
              }
            }
          }
        }
      }
    }
  }
}
