variable "project_id" {
  description = "The Scaleway project of the environment, which holds the zone"
  type        = string
}

variable "region" {
  description = "The project's region, which every unit is given"
  type        = string
}

variable "zone" {
  description = "The domain the project holds, whose zone the hosts belong to"
  type        = string
}

variable "labels" {
  description = "The label of each host under the zone, the empty label for the zone itself"
  type        = list(string)

  validation {
    condition     = alltrue([for label in var.labels : can(regex("^([a-z0-9-]+)?$", label))])
    error_message = "A label is one label of lowercase letters, digits and hyphens, or empty for the zone itself."
  }
}

variable "ipv4" {
  description = "The server's public IPv4 address, for the A records"
  type        = string
}

variable "ipv6" {
  description = "The address of the server's IPv6 network that reaches the cluster, for the AAAA records; none when null"
  type        = string
  default     = null
}
