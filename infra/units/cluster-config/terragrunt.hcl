# What an environment's cluster holds once its add-ons run. Values: repository_url, release_branch,
# release_path, and where OPOS makes the issuer acme_email and ingress_class, and where Argo CD
# serves other tenants argo_cd_shared. From other units' outputs, the cluster's address,
# the workloads' namespace, the settings and the store's credentials, come from the stack.

include "root" {
  path = find_in_parent_folders("root.hcl")
}

include "cluster" {
  path = find_in_parent_folders("cluster.hcl")
}

terraform {
  source = "${get_repo_root()}/infra/modules/cluster-config"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  acme_email     = try(values.acme_email, null)
  ingress_class  = try(values.ingress_class, null)
  argo_cd_shared = try(values.argo_cd_shared, false)
  repository_url = values.repository_url
  release_branch = values.release_branch
  release_path   = values.release_path
}
