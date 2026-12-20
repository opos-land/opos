variable "project_id" {
  description = "The Scaleway project of the environment"
  type        = string
}

variable "region" {
  description = "The region of the project's secrets"
  type        = string
}

variable "namespace" {
  description = "The cluster's namespace of the watcher, which the cluster's managers make"
  type        = string
  default     = "watch"
}

variable "image" {
  description = "Gatus's image, pinned by its digest"
  type        = string

  validation {
    condition     = can(regex("@sha256:[0-9a-f]{64}$", var.image))
    error_message = "The image is pinned by its digest."
  }
}

variable "host" {
  description = "The host the watcher answers on, for production's probe and heartbeat alone"
  type        = string
}

variable "heartbeat_token_secret" {
  description = "The name of the secret holding the token production's alert manager pushes the heartbeat with"
  type        = string
}

variable "discord_webhook_secret" {
  description = "The name of the secret holding the URL of the Discord webhook the watcher posts to"
  type        = string
}

variable "ingress_class" {
  description = "The ingress controller's class"
  type        = string
}

variable "issuer" {
  description = "The ClusterIssuer of the host's certificate, the cluster-config unit's"
  type        = string
}
