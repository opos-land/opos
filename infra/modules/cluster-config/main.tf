# What an environment's cluster holds once its add-ons run, from the settings of env.yaml and the
# other units' outputs (docs/specs/0020-production-deployment.md): the plain settings of OPOS's
# workloads, in their namespace, which the cluster-addons unit makes, the store External Secrets
# reads the environment's secrets from, the issuer of the hosts' certificates, Argo CD's projects,
# and its root application, which follows the environment's release branch, release/production or
# release/dev. Each of these kinds comes with an add-on, so this unit plans once the cluster-addons
# unit is applied.

# The plain settings the workloads read, never a secret: the addresses, the bucket, the relay, the
# database's host and the backups' recipient. A change reaches the pods at their next rollout.
resource "kubernetes_config_map_v1" "environment" {
  metadata {
    name      = "opos-environment"
    namespace = var.namespace
  }

  data = var.settings
}

resource "kubernetes_manifest" "secret_store" {
  manifest = {
    apiVersion = "external-secrets.io/v1"
    kind       = "ClusterSecretStore"
    metadata   = { name = "scaleway" }
    spec = {
      # Only OPOS's namespace uses the store; the shared unit limits which values its key can read.
      conditions = [{ namespaces = [var.namespace] }]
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
# credential (docs/adr/0119-host-production-on-kapsule-with-the-shared-control-plane-and-two-nodes-behind-a-load-balancer.md).
# A cluster shared with other tenants has an issuer of the same name of its own
# (docs/adr/0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md).
resource "kubernetes_manifest" "issuer" {
  count = var.acme_email == null ? 0 : 1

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

# Argo CD's projects, one file each: the root application's, a release's, and the default one,
# which admits nothing. What an application deploys is bounded by its project, so a commit of
# the release branch or of the branch it releases cannot reach past OPOS's namespace and its kinds
# (docs/adr/0151-confine-what-argo-cd-applies-to-a-project-of-each-application.md). An Argo CD
# shared with other tenants keeps its default project, which theirs may use.
locals {
  projects = {
    for file in fileset("${path.module}/projects", "*.yaml") : trimsuffix(file, ".yaml") => file
    if !(var.argo_cd_shared && file == "default.yaml")
  }
}

resource "kubernetes_manifest" "project" {
  for_each = local.projects

  manifest = yamldecode(templatefile("${path.module}/projects/${each.value}", {
    namespace         = var.namespace
    argo_cd_namespace = var.argo_cd_namespace
    repository_url    = var.repository_url
    release_branch    = var.release_branch
  }))

  # Argo CD's server makes the default project when it starts and owns the fields it wrote; the
  # unit takes them over
  field_manager {
    force_conflicts = true
  }
}

# The default project exists before the unit's first apply, made by Argo CD's server
import {
  for_each = toset(contains(keys(local.projects), "default") ? ["default"] : [])
  to       = kubernetes_manifest.project[each.value]
  id       = "apiVersion=argoproj.io/v1alpha1,kind=AppProject,namespace=${var.argo_cd_namespace},name=${each.value}"
}

# The root application: the release branch holds the application of the released commit, which
# Argo CD then deploys into OPOS's namespace
# (docs/adr/0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md)
resource "kubernetes_manifest" "root" {
  manifest = {
    apiVersion = "argoproj.io/v1alpha1"
    kind       = "Application"
    metadata = {
      name      = "release"
      namespace = var.argo_cd_namespace
    }
    spec = {
      project = "release"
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

  depends_on = [kubernetes_manifest.project]
}

moved {
  from = kubernetes_manifest.issuer
  to   = kubernetes_manifest.issuer[0]
}
