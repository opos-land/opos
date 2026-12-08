# Production's logs and alerts in Scaleway Cockpit (docs/specs/0020-production-deployment.md, O1
# and O2): a source the pods' logs are pushed to, kept a short time; the token the log agent
# pushes with, which may write logs and nothing else; the alerts Scaleway keeps for Kubernetes,
# sent to the operators by mail; and, in Cockpit's Grafana, a dashboard of the pods' logs.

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
    if contains([for product in var.alert_products : lower(product)], lower(alert.product_name))
  ]

  dynamic "contact_points" {
    for_each = toset(var.alert_emails)

    content {
      email = contact_points.value
    }
  }
}

# Grafana picks up Cockpit's sources, the alert manager and Scaleway's own dashboards only on a
# sync, which scw runs under the operator's profile of the deploy commands. OpenTofu has no action
# blocks for the provider's own sync yet.
resource "terraform_data" "grafana_sync" {
  triggers_replace = [
    scaleway_cockpit_source.logs.id,
    scaleway_cockpit_alert_manager.this.id,
  ]

  provisioner "local-exec" {
    command = "scw cockpit grafana sync-data-sources project-id=${var.project_id}"
  }
}

data "scaleway_cockpit_grafana" "this" {
  project_id = var.project_id
}

resource "grafana_folder" "opos" {
  uid   = "opos"
  title = "OPOS"

  depends_on = [terraform_data.grafana_sync]
}

# The pods' logs by namespace, app and pod, of this source alone, which Argo CD's links open
resource "grafana_dashboard" "pods_logs" {
  folder = grafana_folder.opos.uid
  config_json = templatefile("${path.module}/pods-logs.json.tftpl", {
    source = scaleway_cockpit_source.logs.name
  })
}
