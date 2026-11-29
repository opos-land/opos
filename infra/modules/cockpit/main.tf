# Production's logs and alerts in Scaleway Cockpit (docs/specs/0017-production-deployment.md, O1
# and O2): a source the pods' logs are pushed to, kept a short time; the token the log agent
# pushes with, which may write logs and nothing else; and the alerts Scaleway keeps for
# Kubernetes, sent to the operators by mail.

resource "scaleway_cockpit_source" "logs" {
  name           = "${var.name}-pods"
  type           = "logs"
  retention_days = var.log_retention_days
  project_id     = var.project_id
  region         = var.region
}

resource "scaleway_cockpit_token" "logs" {
  name       = "${var.name}-log-agent"
  project_id = var.project_id
  region     = var.region

  scopes {
    write_logs    = true
    write_metrics = false
  }
}

data "scaleway_cockpit_preconfigured_alert" "all" {
  project_id = var.project_id
  region     = var.region
}

resource "scaleway_cockpit_alert_manager" "this" {
  project_id = var.project_id
  region     = var.region

  preconfigured_alert_ids = [
    for alert in data.scaleway_cockpit_preconfigured_alert.all.alerts :
    alert.preconfigured_rule_id
    if contains(var.alert_products, alert.product_name)
  ]

  dynamic "contact_points" {
    for_each = toset(var.alert_emails)

    content {
      email = contact_points.value
    }
  }
}
