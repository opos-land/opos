output "logs_push_url" {
  description = "Where the log agent pushes the pods' logs, Loki's push path appended"
  value       = "${scaleway_cockpit_source.logs.push_url}/loki/api/v1/push"
}

output "logs_token" {
  description = "The token the log agent pushes with, which writes logs alone"
  value       = scaleway_cockpit_token.logs.secret_key
  sensitive   = true
}
