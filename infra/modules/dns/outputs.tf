output "hosts" {
  description = "The hosts that point at the load balancer"
  value       = sort(local.hosts)
}
