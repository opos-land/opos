output "logs_push_url" {
  description = "Where the log agent pushes the pods' logs, Loki's push path included"
  value       = scaleway_cockpit_source.logs.push_url
}

output "metrics_push_url" {
  description = "Where the agent pushes the metrics it scrapes, the remote write path included"
  value       = scaleway_cockpit_source.metrics.push_url
}

output "agent_token" {
  description = "The token the agent pushes logs and metrics with, which writes them alone"
  value       = scaleway_cockpit_token.agent.secret_key
  sensitive   = true
}

output "logs_dashboard_url" {
  description = "The dashboard of the pods' logs in Cockpit's Grafana, which Argo CD's links open"
  value       = grafana_dashboard.pods_logs.url
}
