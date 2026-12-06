# Dev's copy of production's backups, on the Coolify server. Values: coolify_project_uuid,
# environment, server_uuid, image, bucket, endpoint, bucket_region, enabled,
# read_access_key_secret, read_key_secret, retention_days.

include "root" {
  path = find_in_parent_folders("root.hcl")
}

include "coolify" {
  path = find_in_parent_folders("coolify.hcl")
}

terraform {
  source = "${get_repo_root()}/infra/modules/backups-pull"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  coolify_project_uuid   = values.coolify_project_uuid
  environment            = values.environment
  server_uuid            = values.server_uuid
  image                  = values.image
  bucket                 = values.bucket
  endpoint               = values.endpoint
  bucket_region          = values.bucket_region
  enabled                = values.enabled
  read_access_key_secret = values.read_access_key_secret
  read_key_secret        = values.read_key_secret
  retention_days         = values.retention_days
}
