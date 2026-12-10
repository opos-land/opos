# What OPOS writes into a cluster it shares with other tenants, whose ingress controller,
# cert-manager, External Secrets and Argo CD the repository that manages the cluster installs
# (docs/adr/0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md): External Secrets' key,
# beside the operator it is read by. No chart: the cluster-config unit writes the secret store,
# OPOS's Argo CD projects and its root application.

# The namespace of OPOS's workloads is the cluster's managers', who make it and keep it; the unit
# reads it, so that a plan stops when it is missing
data "kubernetes_namespace_v1" "opos" {
  metadata {
    name = var.workloads_namespace
  }
}

# External Secrets reads the secrets of the environment's project with a key that may do nothing
# else (docs/adr/0121-keep-every-secret-in-scaleway-secret-manager-and-read-productions-into-its-cluster-through-external-secrets.md)
data "scaleway_secret_version" "eso" {
  project_id  = var.project_id
  region      = var.region
  secret_name = var.eso_key_secret
  revision    = "latest_enabled"
}

resource "kubernetes_secret_v1" "eso" {
  metadata {
    name      = "scaleway-secret-manager"
    namespace = var.external_secrets_namespace
  }

  data = {
    "access-key"        = var.eso_access_key
    "secret-access-key" = base64decode(data.scaleway_secret_version.eso.data)
  }
}
