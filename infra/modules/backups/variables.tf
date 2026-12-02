variable "project_id" {
  description = "The Scaleway project of the environment, the provider's own"
  type        = string
}

variable "region" {
  description = "The region of the bucket, in the EU"
  type        = string

  validation {
    condition     = contains(["fr-par", "nl-ams", "pl-waw"], var.region)
    error_message = "The backups lie in a Scaleway region of the EU."
  }
}

variable "environment" {
  description = "The environment the backups are of, as OPOS_ENV names it"
  type        = string
}

variable "backups_project_id" {
  description = "The Scaleway project that holds the bucket alone, made by the bootstrap"
  type        = string

  validation {
    condition     = can(regex("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", var.backups_project_id))
    error_message = "backups.project_id of env.yaml is empty or no project's id: run mise run deploy:bootstrap first."
  }
}

variable "bucket" {
  description = "The bucket's name, unique across Scaleway's region"
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$", var.bucket))
    error_message = "A bucket's name is 3 to 63 lowercase letters, digits, dots and hyphens."
  }
}

variable "retention_days" {
  description = "How many days a dump is kept, as long as personal data in a backup may be"
  type        = number

  validation {
    condition     = var.retention_days >= 1 && var.retention_days <= 93
    error_message = "A dump is kept at least a day and at most three months (docs/PRODUCT.md, 10)."
  }
}
