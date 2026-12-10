# The records of an environment's hosts in the zone its Scaleway project holds. Values: zone,
# labels, ipv4, ipv6 (optional).

include "root" {
  path = find_in_parent_folders("root.hcl")
}

terraform {
  source = "${get_repo_root()}/infra/modules/records"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  zone   = values.zone
  labels = values.labels
  ipv4   = values.ipv4
  ipv6   = try(values.ipv6, null)
}
