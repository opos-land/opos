# Dev's copy of production's backups, in Dev's cluster. Values: image, bucket, endpoint,
# bucket_region, enabled, read_access_key_secret, read_key_secret, retention_days, volume_size.

include "root" {
  path = find_in_parent_folders("root.hcl")
}

include "cluster" {
  path = find_in_parent_folders("cluster.hcl")
}

terraform {
  source = "${get_repo_root()}/infra/modules/backups-pull"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  image                  = values.image
  bucket                 = values.bucket
  endpoint               = values.endpoint
  bucket_region          = values.bucket_region
  enabled                = values.enabled
  read_access_key_secret = values.read_access_key_secret
  read_key_secret        = values.read_key_secret
  retention_days         = values.retention_days
  volume_size            = values.volume_size
}
