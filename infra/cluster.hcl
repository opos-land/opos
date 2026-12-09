# For the units that reach an environment's cluster, beside root.hcl: the provider of Kubernetes,
# as env.yaml's cluster.kind is reached (scripts/tool-kubeconfig.mjs). A unit that installs charts
# includes this file with expose and generates the provider of Helm from local.helm, so that no
# other unit asks for a provider it does not lock.
#
# A Kapsule cluster, production's, is reached under the operator's own key through scw, which the
# deploy commands point at the operator's profile: no token of the cluster lies in a unit's state,
# and the unit takes the API server's address and CA as the variables apiserver_url and
# cluster_ca_certificate. A k3s cluster, Dev's, through the kubeconfig the deploy commands write
# beside env.yaml for the length of a run, which points at the end of the SSH tunnel they hold
# open (docs/adr/0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md); the file is read
# at each run and never reaches the state.

locals {
  settings   = find_in_parent_folders("env.yaml")
  env        = yamldecode(file(local.settings))
  kubeconfig = "${dirname(local.settings)}/.kubeconfig.yaml"

  kubernetes = {
    kapsule = <<-EOF
      provider "kubernetes" {
        host                   = var.apiserver_url
        cluster_ca_certificate = base64decode(var.cluster_ca_certificate)

        exec {
          api_version = "client.authentication.k8s.io/v1"
          command     = "scw"
          args        = ["k8s", "exec-credential"]
        }
      }
    EOF

    k3s = <<-EOF
      provider "kubernetes" {
        config_path = "${local.kubeconfig}"
      }
    EOF
  }[local.env.cluster.kind]

  helm = {
    kapsule = <<-EOF
      provider "helm" {
        kubernetes = {
          host                   = var.apiserver_url
          cluster_ca_certificate = base64decode(var.cluster_ca_certificate)

          exec = {
            api_version = "client.authentication.k8s.io/v1"
            command     = "scw"
            args        = ["k8s", "exec-credential"]
          }
        }
      }
    EOF

    k3s = <<-EOF
      provider "helm" {
        kubernetes = {
          config_path = "${local.kubeconfig}"
        }
      }
    EOF
  }[local.env.cluster.kind]
}

generate "cluster" {
  path      = "cluster.tf"
  if_exists = "overwrite_terragrunt"
  contents  = local.kubernetes
}
