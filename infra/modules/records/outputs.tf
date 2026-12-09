output "hosts" {
  description = "Each host the records name"
  value       = [for label in var.labels : label == "" ? var.zone : "${label}.${var.zone}"]
}
