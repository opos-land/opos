# The outside watcher of production, Gatus, in the environment's cluster. Values: image, host,
# heartbeat_token_secret, discord_webhook_secret, ingress_class, issuer.

include "root" {
  path = find_in_parent_folders("root.hcl")
}

include "cluster" {
  path = find_in_parent_folders("cluster.hcl")
}

terraform {
  source = "${get_repo_root()}/infra/modules/watch"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  image                  = values.image
  host                   = values.host
  heartbeat_token_secret = values.heartbeat_token_secret
  discord_webhook_secret = values.discord_webhook_secret
  ingress_class          = values.ingress_class
  issuer                 = values.issuer
}
