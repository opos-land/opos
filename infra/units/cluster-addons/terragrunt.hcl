# What production's cluster runs beside OPOS's workloads, and their namespace. Values: cluster_name,
# charts, load_balancer_type, eso_key_secret, workloads_namespace, log_namespaces, supabase_ref,
# supabase_metrics_key_secret, probe_urls. From other units' outputs, the cluster's address, the
# load balancer's IP, External Secrets' access key and Cockpit's push addresses, the agent's token
# and the dashboard of the logs, come from the stack.

include "root" {
  path = find_in_parent_folders("root.hcl")
}

terraform {
  source = "${get_repo_root()}/infra/modules/cluster-addons"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  cluster_name        = values.cluster_name
  charts              = values.charts
  load_balancer_type  = values.load_balancer_type
  eso_key_secret      = values.eso_key_secret
  workloads_namespace = values.workloads_namespace
  log_namespaces      = values.log_namespaces
  supabase_ref        = values.supabase_ref
  probe_urls          = values.probe_urls

  supabase_metrics_key_secret = values.supabase_metrics_key_secret
}
