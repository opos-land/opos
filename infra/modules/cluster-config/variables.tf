variable "project_id" {
  description = "The Scaleway project of the environment, whose secrets the store reads"
  type        = string
}

variable "region" {
  description = "The region of the project's secrets"
  type        = string
}

variable "apiserver_url" {
  description = "The address of a Kapsule cluster's API server, which infra/cluster.hcl reaches it at"
  type        = string
  default     = null
}

variable "cluster_ca_certificate" {
  description = "The CA of a Kapsule cluster's API server, in base64"
  type        = string
  default     = null
}

variable "namespace" {
  description = "The namespace of OPOS's workloads"
  type        = string
}

variable "settings" {
  description = "The plain settings of the workloads, by the name of their variable; never a secret"
  type        = map(string)
}

variable "secret_store_credentials" {
  description = "The Kubernetes secret, by namespace and name, that holds External Secrets' key"
  type = object({
    namespace = string
    name      = string
  })
}

variable "acme_email" {
  description = "The operators' address, which Let's Encrypt writes to about the certificates; null where the cluster has an issuer letsencrypt of its own"
  type        = string
  default     = null
}

variable "ingress_class" {
  description = "The ingress controller's class, which answers the HTTP challenge of the issuer the unit makes"
  type        = string
  default     = null
}

variable "argo_cd_shared" {
  description = "Whether Argo CD serves other tenants of the cluster, whose default project the unit then leaves alone"
  type        = bool
  default     = false
}

variable "argo_cd_namespace" {
  description = "Where Argo CD runs"
  type        = string
}

variable "repository_url" {
  description = "The public repository Argo CD reads"
  type        = string
}

variable "release_branch" {
  description = "The branch that names the released commit"
  type        = string
}

variable "release_path" {
  description = "The directory of the branch that holds the application of the release"
  type        = string
}
