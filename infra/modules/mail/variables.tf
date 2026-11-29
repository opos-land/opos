variable "project_id" {
  description = "The Scaleway project of the environment"
  type        = string
}

variable "region" {
  description = "The region of the project's Transactional Email"
  type        = string
}

variable "zone" {
  description = "The domain the project holds, which the environment's mail is sent from"
  type        = string
}

variable "write_records" {
  description = "Whether the zone is Scaleway's, in the project, and this unit writes its records and waits for the validation"
  type        = bool
  default     = true
}
