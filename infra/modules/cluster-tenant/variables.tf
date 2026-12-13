variable "project_id" {
  description = "The Scaleway project of the environment, the provider's own"
  type        = string
}

variable "region" {
  description = "The region of the project's secrets"
  type        = string
}

variable "eso_key_secret" {
  description = "The secret that holds the secret key of External Secrets' key, made by the shared unit"
  type        = string
}

variable "eso_access_key" {
  description = "The access key of External Secrets' key"
  type        = string
}

variable "workloads_namespace" {
  description = "The namespace of OPOS's workloads, which Argo CD deploys into"
  type        = string
}

variable "external_secrets_namespace" {
  description = "Where the cluster's External Secrets runs, and nothing else"
  type        = string
}

variable "argo_cd_namespace" {
  description = "Where the cluster's Argo CD runs"
  type        = string
}
