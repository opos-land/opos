output "url" {
  description = "The address of the watcher, which production's Cockpit probes and pushes its heartbeat to"
  value       = "https://${var.host}"
}
