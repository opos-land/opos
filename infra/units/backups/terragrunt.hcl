# Production's backups bucket, in the project the bootstrap made for it. Values: environment,
# backups_project_id, bucket, retention_days.

include "root" {
  path = find_in_parent_folders("root.hcl")
}

terraform {
  source = "${get_repo_root()}/infra/modules/backups"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  environment        = values.environment
  backups_project_id = values.backups_project_id
  bucket             = values.bucket
  retention_days     = values.retention_days
}
