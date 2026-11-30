output "service" {
  description = "The Coolify service that pulls the backups; none until production's read key is set"
  value       = one(coolify_service.this[*].uuid)
}
