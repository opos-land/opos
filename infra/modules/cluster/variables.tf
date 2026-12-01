variable "project_id" {
  description = "The Scaleway project of the environment, the provider's own"
  type        = string
}

variable "region" {
  description = "The region of the cluster, in the EU"
  type        = string

  validation {
    condition     = contains(["fr-par", "nl-ams", "pl-waw"], var.region)
    error_message = "Production runs in a Scaleway region of the EU."
  }
}

variable "environment" {
  description = "The environment the cluster runs, as OPOS_ENV names it"
  type        = string
}

variable "name" {
  description = "The name of the cluster, its pool and its Private Network"
  type        = string
}

variable "zone" {
  description = "The zone of the nodes and of the load balancer's IP"
  type        = string
}

variable "kubernetes_version" {
  description = "The minor version of Kubernetes, x.y, one Kapsule supports (scw k8s version list)"
  type        = string

  validation {
    condition     = can(regex("^1\\.[0-9]+$", var.kubernetes_version))
    error_message = "With patch upgrades on, the version is a minor one, such as 1.35."
  }
}

variable "node_type" {
  description = "The Instance type of a node"
  type        = string
}

variable "node_count" {
  description = "How many nodes the pool keeps"
  type        = number

  validation {
    condition     = var.node_count >= 2
    error_message = "Production keeps at least two nodes, so that a node lost leaves every host answering."
  }
}

variable "root_volume_size_in_gb" {
  description = "The size of a node's system volume, local SSD"
  type        = number
}

variable "private_network_subnet" {
  description = "The IPv4 subnet of the cluster's Private Network, which the ingress controller trusts the PROXY protocol from"
  type        = string

  validation {
    condition     = can(cidrhost(var.private_network_subnet, 0))
    error_message = "The subnet is an IPv4 CIDR."
  }
}

variable "maintenance_window_day" {
  description = "The day of the patch upgrades' maintenance window, monday to sunday or any"
  type        = string
}

variable "maintenance_window_start_hour" {
  description = "The hour, in UTC, the two hours of the maintenance window start at"
  type        = number
}
