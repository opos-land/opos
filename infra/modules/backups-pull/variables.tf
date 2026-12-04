variable "project_id" {
  description = "Dev's Scaleway project, whose Secret Manager holds the read key"
  type        = string
}

variable "region" {
  description = "The region of Dev's secrets"
  type        = string
}

variable "coolify_project_uuid" {
  description = "Dev's project in Coolify"
  type        = string
}

variable "environment" {
  description = "The environment in Coolify's project that holds the pull, apart from what serves CI"
  type        = string
}

variable "server_uuid" {
  description = "The Coolify server"
  type        = string
}

variable "image" {
  description = "rclone's image, pinned by its digest"
  type        = string

  validation {
    condition     = can(regex("^rclone/rclone:[0-9.]+@sha256:[0-9a-f]{64}$", var.image))
    error_message = "rclone's image is pinned by its digest."
  }
}

variable "bucket" {
  description = "Production's backups bucket"
  type        = string
}

variable "endpoint" {
  description = "The S3 API of the bucket's region"
  type        = string
}

variable "bucket_region" {
  description = "The bucket's region"
  type        = string
}

variable "enabled" {
  description = "Whether Dev pulls the backups: false until an operator entered both halves of production's read key"
  type        = bool
  default     = false
}

variable "read_access_key_secret" {
  description = "The secret of Dev's project that holds the access key of production's key that only reads the bucket, entered by an operator of both environments"
  type        = string
}

variable "read_key_secret" {
  description = "The secret of Dev's project that holds that key's secret key, entered by an operator of both environments"
  type        = string
}

variable "retention_days" {
  description = "How many days a copy is kept, as long as the bucket keeps a dump"
  type        = number

  validation {
    condition     = var.retention_days >= 1 && var.retention_days <= 93
    error_message = "A copy is kept at least a day and at most three months (docs/PRODUCT.md, 10)."
  }
}
