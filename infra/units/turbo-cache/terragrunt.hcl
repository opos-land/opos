# The Turborepo remote cache of CI in the environment's cluster, with its two hosts. Values:
# image, host_rw, host_ro, token_rw_secret, token_ro_secret, volume_size, ingress_class, issuer.

include "root" {
  path = find_in_parent_folders("root.hcl")
}

include "cluster" {
  path = find_in_parent_folders("cluster.hcl")
}

terraform {
  source = "${get_repo_root()}/infra/modules/turbo-cache"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  image           = values.image
  host_rw         = values.host_rw
  host_ro         = values.host_ro
  token_rw_secret = values.token_rw_secret
  token_ro_secret = values.token_ro_secret
  volume_size     = values.volume_size
  ingress_class   = values.ingress_class
  issuer          = values.issuer
}
