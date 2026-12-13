output "secret_store_credentials" {
  description = "The Kubernetes secret, by namespace and name, that holds External Secrets' key"
  value = {
    namespace = kubernetes_secret_v1.eso.metadata[0].namespace
    name      = kubernetes_secret_v1.eso.metadata[0].name
  }
}

output "workloads_namespace" {
  description = "The namespace of OPOS's workloads"
  value       = data.kubernetes_namespace_v1.opos.metadata[0].name
}

output "argo_cd_namespace" {
  description = "Where the cluster's Argo CD runs, and OPOS's root application with it"
  value       = var.argo_cd_namespace
}
