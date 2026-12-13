variable "project_id" {
  description = "The Scaleway project of the environment"
  type        = string
}

variable "region" {
  description = "The region of the project's secrets"
  type        = string
}

variable "namespace" {
  description = "The cluster's namespace of the cache, which the cluster's managers make"
  type        = string
  default     = "turbo-cache"
}

variable "image" {
  description = "The cache server's image, pinned by its digest"
  type        = string

  validation {
    condition     = can(regex("@sha256:[0-9a-f]{64}$", var.image))
    error_message = "The image is pinned by its digest."
  }
}

variable "host_rw" {
  description = "The host of the instance that reads and writes"
  type        = string
}

variable "host_ro" {
  description = "The host of the instance that only reads"
  type        = string
}

variable "token_rw_secret" {
  description = "The name of the secret holding the token of the instance that reads and writes"
  type        = string
}

variable "token_ro_secret" {
  description = "The name of the secret holding the token of the instance that only reads"
  type        = string
}

variable "volume_size" {
  description = "The size of the volume of artifacts, such as 20Gi; the server never evicts on its own"
  type        = string
}

variable "ingress_class" {
  description = "The ingress controller's class"
  type        = string
}

variable "issuer" {
  description = "The ClusterIssuer of the hosts' certificates, the cluster-config unit's"
  type        = string
}
