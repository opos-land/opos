output "namespace" {
  description = "The cluster's namespace of the pull, whose volume holds the copies; none until production's read key is set"
  value       = one(data.kubernetes_namespace_v1.this[*].metadata[0].name)
}
