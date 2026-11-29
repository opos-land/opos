# What production's cluster holds once its add-ons run, from the settings of env.yaml and the other
# units' outputs (docs/specs/0017-production-deployment.md): the namespace of OPOS's workloads and
# its plain settings, the store External Secrets reads production's secrets from, the issuer of the
# hosts' certificates, and Argo CD's root application, which follows release/production. Each of
# these kinds comes with an add-on, so this unit plans once the cluster-addons unit is applied.

resource "kubernetes_namespace_v1" "opos" {
  metadata {
    name = var.namespace
  }
}

# The plain settings the workloads read, never a secret: the addresses, the bucket, the relay, the
# database's host and the backups' recipient. A change reaches the pods at their next rollout.
resource "kubernetes_config_map_v1" "environment" {
  metadata {
    name      = "opos-environment"
    namespace = kubernetes_namespace_v1.opos.metadata[0].name
  }

  data = var.settings
}

resource "kubernetes_manifest" "secret_store" {
  manifest = {
    apiVersion = "external-secrets.io/v1"
    kind       = "ClusterSecretStore"
    metadata   = { name = "scaleway" }
    spec = {
      # Only OPOS's namespace reads production's secrets through it
      conditions = [{ namespaces = [kubernetes_namespace_v1.opos.metadata[0].name] }]
      provider = {
        scaleway = {
          region    = var.region
          projectId = var.project_id
          accessKey = {
            secretRef = {
              namespace = var.secret_store_credentials.namespace
              name      = var.secret_store_credentials.name
              key       = "access-key"
            }
          }
          secretKey = {
            secretRef = {
              namespace = var.secret_store_credentials.namespace
              name      = var.secret_store_credentials.name
              key       = "secret-access-key"
            }
          }
        }
      }
    }
  }
}

# Let's Encrypt, by the HTTP challenge through the ingress controller: the cluster holds no DNS
# credential (docs/adr/0116)
resource "kubernetes_manifest" "issuer" {
  manifest = {
    apiVersion = "cert-manager.io/v1"
    kind       = "ClusterIssuer"
    metadata   = { name = "letsencrypt" }
    spec = {
      acme = {
        server              = "https://acme-v02.api.letsencrypt.org/directory"
        email               = var.acme_email
        privateKeySecretRef = { name = "letsencrypt-account" }
        solvers = [{
          http01 = { ingress = { ingressClassName = var.ingress_class } }
        }]
      }
    }
  }
}

# The root application: release/production holds the application of the released commit, which
# Argo CD then deploys into OPOS's namespace
# (docs/adr/0117-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md)
resource "kubernetes_manifest" "root" {
  manifest = {
    apiVersion = "argoproj.io/v1alpha1"
    kind       = "Application"
    metadata = {
      name      = "release"
      namespace = var.argo_cd_namespace
    }
    spec = {
      project = "default"
      source = {
        repoURL        = var.repository_url
        targetRevision = var.release_branch
        path           = var.release_path
      }
      destination = {
        server    = "https://kubernetes.default.svc"
        namespace = var.argo_cd_namespace
      }
      syncPolicy = {
        automated = { prune = true, selfHeal = true }
      }
    }
  }
}
