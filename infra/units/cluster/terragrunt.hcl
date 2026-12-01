# Production's Kapsule cluster, its pool and its Private Network, and the load balancer's IP.
# Values: environment, name, region, zone, kubernetes_version, node_type, node_count,
# root_volume_size_in_gb, private_network_subnet, maintenance_window_day, maintenance_window_start_hour.

include "root" {
  path = find_in_parent_folders("root.hcl")
}

terraform {
  source = "${get_repo_root()}/infra/modules/cluster"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  environment                   = values.environment
  name                          = values.name
  region                        = values.region
  zone                          = values.zone
  kubernetes_version            = values.kubernetes_version
  node_type                     = values.node_type
  node_count                    = values.node_count
  root_volume_size_in_gb        = values.root_volume_size_in_gb
  private_network_subnet        = values.private_network_subnet
  maintenance_window_day        = values.maintenance_window_day
  maintenance_window_start_hour = values.maintenance_window_start_hour
}
