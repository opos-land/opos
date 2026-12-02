output "endpoint" {
  description = "The namespace's address, which every image name of a release starts with"
  value       = scaleway_registry_namespace.this.endpoint
}
