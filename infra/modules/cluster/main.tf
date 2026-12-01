# Production's Kapsule cluster (docs/adr/0116-host-production-on-kapsule-with-the-shared-control-plane-and-two-nodes-behind-a-load-balancer.md,
# docs/specs/0017-production-deployment.md, P2): the Mutualized control plane, which costs
# nothing, and one pool of nodes in a Private Network. A node keeps a public IPv4 for its outbound
# traffic alone; Kapsule's security group drops every inbound connection to it. What runs on the
# cluster is the add-ons' unit's and Argo CD's.

resource "scaleway_vpc_private_network" "this" {
  name       = var.name
  project_id = var.project_id
  region     = var.region
  tags       = ["environment:${var.environment}"]

  ipv4_subnet {
    subnet = var.private_network_subnet
  }
}

# The load balancer's address, reserved apart from the load balancer the ingress controller's
# Service makes: the records of the hosts point at it, and it outlives a Service made again
resource "scaleway_lb_ip" "ingress" {
  project_id = var.project_id
  zone       = var.zone
  tags       = ["environment:${var.environment}", "purpose:ingress"]
}

resource "scaleway_k8s_cluster" "this" {
  name        = var.name
  description = "Production's workloads, deployed by Argo CD"
  type        = "kapsule"
  version     = var.kubernetes_version
  cni         = "cilium"
  project_id  = var.project_id
  region      = var.region
  tags        = ["environment:${var.environment}"]

  private_network_id = scaleway_vpc_private_network.this.id

  # A cluster destroyed by mistake takes nothing else with it: the load balancer's IP and the
  # volumes stay, to be removed by hand
  delete_additional_resources = false

  # Patch versions come in the maintenance window; a minor version is raised in env.yaml
  auto_upgrade {
    enable                        = true
    maintenance_window_start_hour = var.maintenance_window_start_hour
    maintenance_window_day        = var.maintenance_window_day
  }
}

# Two nodes, so that a node lost leaves a replica of every workload. An upgrade adds a node and
# drains at most one, the fewest Kapsule takes; the workloads' disruption budgets keep a replica of
# each running while a node drains.
resource "scaleway_k8s_pool" "this" {
  cluster_id  = scaleway_k8s_cluster.this.id
  name        = "${var.name}-nodes"
  node_type   = var.node_type
  size        = var.node_count
  min_size    = var.node_count
  max_size    = var.node_count
  zone        = var.zone
  region      = var.region
  autohealing = true
  autoscaling = false

  root_volume_type       = "l_ssd"
  root_volume_size_in_gb = var.root_volume_size_in_gb

  upgrade_policy {
    max_surge       = 1
    max_unavailable = 1
  }

  tags = ["environment:${var.environment}"]
}
