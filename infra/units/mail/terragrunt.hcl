# The environment's transactional mail through Scaleway, sent from its domain. Values: zone, and
# write_records where another unit writes the zone's records.

include "root" {
  path = find_in_parent_folders("root.hcl")
}

terraform {
  source = "${get_repo_root()}/infra/modules/mail"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  zone          = values.zone
  write_records = try(values.write_records, true)
}
