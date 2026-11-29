variable "project_id" {
  description = "The Scaleway project of the environment, the provider's own"
  type        = string
}

variable "region" {
  description = "The region of the registry, the cluster's"
  type        = string
}

variable "name" {
  description = "The namespace's name, unique across Scaleway's region"
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]{2,61}[a-z0-9]$", var.name))
    error_message = "A namespace's name is 4 to 63 lowercase letters, digits and hyphens."
  }
}
