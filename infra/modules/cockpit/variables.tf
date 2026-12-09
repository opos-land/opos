variable "project_id" {
  description = "The Scaleway project of the environment, the provider's own"
  type        = string
}

variable "region" {
  description = "The region of Cockpit, the cluster's"
  type        = string
}

variable "name" {
  description = "The prefix of the source and the token"
  type        = string
}

variable "log_retention_days" {
  description = "How many days the pods' logs are kept"
  type        = number

  validation {
    condition     = var.log_retention_days >= 1 && var.log_retention_days <= 31
    error_message = "The logs are kept a short time: 1 to 31 days."
  }
}

variable "alert_products" {
  description = "The Scaleway products whose preconfigured alerts are on, such as kubernetes"
  type        = list(string)
}

variable "alert_emails" {
  description = "Where the alerts go: the operators' address, never a person's in the repository"
  type        = list(string)

  validation {
    condition     = length(var.alert_emails) > 0
    error_message = "An alert reaches at least one address."
  }
}

variable "alert_emails_secret" {
  description = "The entered secret holding more addresses the alerts go to, split by commas or lines"
  type        = string
}

variable "discord_webhook_secret" {
  description = "The entered secret holding the webhook of the Discord channel the critical alerts reach"
  type        = string
}

variable "scripts_dir" {
  description = "The repository's scripts directory, which holds the script that adds Discord to the alert manager"
  type        = string
}

variable "operator_secret_key" {
  description = "The operator's own secret key, which Grafana's provider signs in to Cockpit's Grafana with; the deploy commands hand it over"
  type        = string
  sensitive   = true
  ephemeral   = true
}
