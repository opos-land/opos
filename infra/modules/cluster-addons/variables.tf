variable "project_id" {
  description = "The Scaleway project of the environment, the provider's own"
  type        = string
}

variable "region" {
  description = "The region of the project's secrets"
  type        = string
}

variable "cluster_name" {
  description = "The cluster's name, which labels its logs"
  type        = string
}

variable "apiserver_url" {
  description = "The address of the cluster's API server"
  type        = string
}

variable "cluster_ca_certificate" {
  description = "The CA of the cluster's API server, in base64"
  type        = string
}

variable "charts" {
  description = "The exact version of each chart, at least seven days old"
  type = object({
    traefik            = string
    cert_manager       = string
    external_secrets   = string
    argo_cd            = string
    alloy              = string
    kube_state_metrics = string
    node_exporter      = string
  })
}

variable "ingress_ip_id" {
  description = "The id of the reserved IP the load balancer takes"
  type        = string
}

variable "ingress_zone" {
  description = "The zone of the load balancer"
  type        = string
}

variable "load_balancer_type" {
  description = "The load balancer's offer, such as LB-S"
  type        = string
}

variable "private_network_subnet" {
  description = "The subnet the load balancer and the nodes reach the ingress controller from, the only source of a PROXY header it trusts"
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

variable "logs_push_url" {
  description = "Where the pods' logs are pushed"
  type        = string
}

variable "metrics_push_url" {
  description = "Where the metrics the agent scrapes are pushed"
  type        = string
}

variable "agent_token" {
  description = "The token the logs and the metrics are pushed with"
  type        = string
  sensitive   = true
}

variable "probe_urls" {
  description = "The address the agent probes of each host, by its name, the API's at its readiness check"
  type        = map(string)
}

variable "supabase_ref" {
  description = "The reference of the Supabase project whose metrics the agent scrapes"
  type        = string
}

variable "supabase_metrics_key_secret" {
  description = "The secret that holds the key the agent reads Supabase's metrics with, which the supabase unit writes"
  type        = string
}

variable "workloads_namespace" {
  description = "The namespace of OPOS's workloads, which Argo CD deploys into"
  type        = string
}

variable "log_namespaces" {
  description = "The namespaces whose pods' logs go to Cockpit"
  type        = list(string)
}

variable "logs_dashboard_url" {
  description = "The dashboard of the pods' logs in Cockpit's Grafana, which Argo CD's links open"
  type        = string
}
