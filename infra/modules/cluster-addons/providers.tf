# The cluster is reached under the operator's own key, through scw, which the deploy commands point
# at the operator's profile: no token of the cluster lies in this unit's state.
provider "kubernetes" {
  host                   = var.apiserver_url
  cluster_ca_certificate = base64decode(var.cluster_ca_certificate)

  exec {
    api_version = "client.authentication.k8s.io/v1"
    command     = "scw"
    args        = ["k8s", "exec-credential"]
  }
}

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
