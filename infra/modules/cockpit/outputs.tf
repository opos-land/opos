output "logs_push_url" {
  description = "Where the log agent pushes the pods' logs, Loki's push path included"
  value       = scaleway_cockpit_source.logs.push_url
}

output "logs_token" {
  description = "The token the log agent pushes with, which writes logs alone"
  value       = scaleway_cockpit_token.logs.secret_key
  sensitive   = true
}

output "logs_dashboard_url" {
  description = "The dashboard of the pods' logs in Cockpit's Grafana, which Argo CD's links open"
  value       = grafana_dashboard.pods_logs.url
}
