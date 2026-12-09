# What an environment's cluster runs beside OPOS's workloads, and their namespace. Values:
# cluster_name, charts, eso_key_secret, workloads_namespace, and where Scaleway's load balancer
# fronts the cluster load_balancer_type, and where Cockpit watches it log_namespaces, supabase_ref,
# supabase_metrics_key_secret, probe_urls. From other units' outputs, a Kapsule cluster's address,
# the load balancer's IP, External Secrets' access key and Cockpit's push addresses, the agent's
# token and the dashboard of the logs, come from the stack.

include "root" {
  path = find_in_parent_folders("root.hcl")
}

include "cluster" {
  path   = find_in_parent_folders("cluster.hcl")
  expose = true
}

# The provider of Helm, for the charts of the add-ons alone
generate "helm" {
  path      = "helm.tf"
  if_exists = "overwrite_terragrunt"
  contents  = include.cluster.locals.helm
}

terraform {
  source = "${get_repo_root()}/infra/modules/cluster-addons"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  cluster_name        = values.cluster_name
  charts              = values.charts
  eso_key_secret      = values.eso_key_secret
  workloads_namespace = values.workloads_namespace
  load_balancer_type  = try(values.load_balancer_type, null)
  log_namespaces      = try(values.log_namespaces, null)
  supabase_ref        = try(values.supabase_ref, null)
  probe_urls          = try(values.probe_urls, null)

  supabase_metrics_key_secret = try(values.supabase_metrics_key_secret, null)
}
