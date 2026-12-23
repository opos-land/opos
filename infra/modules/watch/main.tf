# The outside watcher in Dev's cluster
# (docs/adr/0192-watch-production-from-outside-with-gatus-on-devs-k3s.md):
# one Gatus, configured by gatus.yaml alone. Only two paths reach it from the Internet: its health
# check, which production's Cockpit probes, and the push of production's heartbeat, which Gatus
# guards with the token. Its page is not routed, though reached inside the shared cluster: an
# operator opens it with tool:gatus, a port-forward.
#
# The config is a mounted file and Gatus reads it once, so a new file or a new secret restarts it.

# The namespace is the cluster's managers', who make it and keep it; the unit reads it
data "kubernetes_namespace_v1" "this" {
  metadata {
    name = var.namespace
  }
}

# The values pass through this unit's encrypted state on their way to the cluster
data "scaleway_secret_version" "heartbeat_token" {
  project_id  = var.project_id
  region      = var.region
  secret_name = var.heartbeat_token_secret
  revision    = "latest_enabled"
}

data "scaleway_secret_version" "discord_webhook" {
  project_id  = var.project_id
  region      = var.region
  secret_name = var.discord_webhook_secret
  revision    = "latest_enabled"
}

resource "kubernetes_secret_v1" "secrets" {
  metadata {
    name      = "secrets"
    namespace = data.kubernetes_namespace_v1.this.metadata[0].name
  }

  data = {
    HEARTBEAT_TOKEN     = base64decode(data.scaleway_secret_version.heartbeat_token.data)
    DISCORD_WEBHOOK_URL = base64decode(data.scaleway_secret_version.discord_webhook.data)
  }
}

resource "kubernetes_config_map_v1" "config" {
  metadata {
    name      = "config"
    namespace = data.kubernetes_namespace_v1.this.metadata[0].name
  }

  data = {
    "gatus.yaml" = file("${path.module}/gatus.yaml")
  }
}

resource "kubernetes_deployment_v1" "this" {
  metadata {
    name      = "watch"
    namespace = data.kubernetes_namespace_v1.this.metadata[0].name
  }

  spec {
    replicas = 1

    selector {
      match_labels = { "app.kubernetes.io/name" = "watch" }
    }

    template {
      metadata {
        labels = { "app.kubernetes.io/name" = "watch" }
        # A new config or a new secret restarts it
        annotations = {
          "opos.land/config" = sha256(join(",", [
            file("${path.module}/gatus.yaml"),
            data.scaleway_secret_version.heartbeat_token.created_at,
            data.scaleway_secret_version.discord_webhook.created_at,
          ]))
        }
      }

      spec {
        # Gatus needs no user of its own: nobody, which the image's static binary runs as
        security_context {
          run_as_non_root = true
          run_as_user     = 65534
          run_as_group    = 65534
          seccomp_profile {
            type = "RuntimeDefault"
          }
        }

        container {
          name  = "watch"
          image = var.image

          port {
            name           = "http"
            container_port = 8080
          }

          env {
            name  = "GATUS_CONFIG_PATH"
            value = "/config/gatus.yaml"
          }
          env {
            name = "HEARTBEAT_TOKEN"
            value_from {
              secret_key_ref {
                name = kubernetes_secret_v1.secrets.metadata[0].name
                key  = "HEARTBEAT_TOKEN"
              }
            }
          }
          env {
            name = "DISCORD_WEBHOOK_URL"
            value_from {
              secret_key_ref {
                name = kubernetes_secret_v1.secrets.metadata[0].name
                key  = "DISCORD_WEBHOOK_URL"
              }
            }
          }

          # Dev's k3s is shared with its other workloads: Gatus keeps its results in memory, so a
          # leak ends at the limit and not at the node
          resources {
            requests = {
              cpu    = "20m"
              memory = "64Mi"
            }
            limits = {
              memory = "256Mi"
            }
          }

          volume_mount {
            name       = "config"
            mount_path = "/config"
            read_only  = true
          }

          readiness_probe {
            http_get {
              path = "/health"
              port = "http"
            }
            period_seconds = 30
          }

          liveness_probe {
            http_get {
              path = "/health"
              port = "http"
            }
            period_seconds    = 30
            failure_threshold = 3
          }

          security_context {
            allow_privilege_escalation = false
            run_as_non_root            = true
            read_only_root_filesystem  = true
            capabilities {
              drop = ["ALL"]
            }
          }
        }

        volume {
          name = "config"
          config_map {
            name = kubernetes_config_map_v1.config.metadata[0].name
          }
        }
      }
    }
  }
}

resource "kubernetes_service_v1" "this" {
  metadata {
    name      = "watch"
    namespace = data.kubernetes_namespace_v1.this.metadata[0].name
  }

  spec {
    selector = { "app.kubernetes.io/name" = "watch" }
    port {
      name        = "http"
      port        = 8080
      target_port = "http"
    }
  }
}

# The host over https alone, with a certificate of the cluster-config unit's issuer; only the two
# paths are routed, each Exact so that nothing under them is. The second is the heartbeat's push,
# whose key is the external endpoint's group, an underscore and its name; scripts/watch.test.mjs
# checks it against gatus.yaml and the alert manager's script.
resource "kubernetes_ingress_v1" "this" {
  metadata {
    name      = "watch"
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
      secret_name = "watch-certificate"
      hosts       = [var.host]
    }

    rule {
      host = var.host
      http {
        path {
          path      = "/health"
          path_type = "Exact"
          backend {
            service {
              name = kubernetes_service_v1.this.metadata[0].name
              port {
                name = "http"
              }
            }
          }
        }
        path {
          path      = "/api/v1/endpoints/production_cockpit-heartbeat/external"
          path_type = "Exact"
          backend {
            service {
              name = kubernetes_service_v1.this.metadata[0].name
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
