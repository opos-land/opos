# What production's cluster holds once its add-ons run. Values: namespace, acme_email,
# ingress_class, repository_url, release_branch, release_path. From other units' outputs, the
# cluster's address, the settings and the store's credentials, come from the stack.

include "root" {
  path = find_in_parent_folders("root.hcl")
}

terraform {
  source = "${get_repo_root()}/infra/modules/cluster-config"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  namespace      = values.namespace
  acme_email     = values.acme_email
  ingress_class  = values.ingress_class
  repository_url = values.repository_url
  release_branch = values.release_branch
  release_path   = values.release_path
}
