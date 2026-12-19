# Production's logs and alerts in Cockpit, in the cluster's region. Values: name, region,
# log_retention_days, alert_products, alert_emails, alert_emails_secret, discord_webhook_secret,
# watcher_url, heartbeat_token_secret, heartbeat_token_version.

include "root" {
  path = find_in_parent_folders("root.hcl")
}

terraform {
  source = "${get_repo_root()}/infra/modules/cockpit"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  name                    = values.name
  region                  = values.region
  log_retention_days      = values.log_retention_days
  alert_products          = values.alert_products
  alert_emails            = values.alert_emails
  alert_emails_secret     = values.alert_emails_secret
  discord_webhook_secret  = values.discord_webhook_secret
  watcher_url             = values.watcher_url
  heartbeat_token_secret  = values.heartbeat_token_secret
  heartbeat_token_version = values.heartbeat_token_version
  # The script that adds Discord and the watcher to the alert manager, run where the unit is applied
  scripts_dir = "${get_repo_root()}/scripts"
}
