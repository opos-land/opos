# Production's logs, metrics and alerts in Scaleway Cockpit (docs/specs/0020-production-deployment.md,
# Observing): a source the pods' logs are pushed to, kept a short time, and one for the metrics the
# agent scrapes, kept the period Cockpit keeps free; the token the agent pushes both with, which
# may write and nothing else; the rules of rules/ and any alerts Scaleway keeps for its products,
# sent to the operators by mail; and, in Cockpit's Grafana, a dashboard of the pods' logs
# (docs/adr/0157-alert-on-production-from-metrics-and-logs-pushed-to-cockpit.md).

resource "scaleway_cockpit_source" "logs" {
  name           = "${var.name}-pods"
  type           = "logs"
  retention_days = var.log_retention_days
  project_id     = var.project_id
  region         = var.region
}

resource "scaleway_cockpit_source" "metrics" {
  name           = "${var.name}-metrics"
  type           = "metrics"
  retention_days = 31
  project_id     = var.project_id
  region         = var.region
}

resource "scaleway_cockpit_token" "agent" {
  name       = "${var.name}-agent"
  project_id = var.project_id
  region     = var.region

  scopes {
    write_logs          = true
    write_metrics       = true
    query_logs          = false
    query_metrics       = false
    setup_logs_rules    = false
    setup_metrics_rules = false
    setup_alerts        = false
  }
}

data "scaleway_cockpit_preconfigured_alert" "all" {
  project_id = var.project_id
  region     = var.region
}

# The addresses entered into a secret, one or more split by commas or lines, beside the operators':
# a person's address stays out of the repository. In the provider's region, the project's, where
# the secrets are, not Cockpit's
data "scaleway_secret_version" "alert_emails" {
  project_id  = var.project_id
  secret_name = var.alert_emails_secret
  revision    = "latest_enabled"
}

locals {
  # An address is no credential: the plan shows where the alerts go
  alert_emails = distinct(concat(var.alert_emails, [
    for address in split(",", replace(nonsensitive(base64decode(data.scaleway_secret_version.alert_emails.data)), "\n", ",")) :
    trimspace(address) if trimspace(address) != ""
  ]))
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
    for_each = local.alert_emails

    content {
      email = contact_points.value
    }
  }
}

# The rules of rules/, one group a file, in the namespace opos of each source's ruler, sent with the
# operator's own key, which reaches neither a plan nor the state. A change of a file or a source
# sends them all again; Cockpit's alert manager sends what they fire to the contact points above.
resource "terraform_data" "rules" {
  triggers_replace = [
    scaleway_cockpit_source.metrics.id,
    scaleway_cockpit_source.logs.id,
    sha256(join("", [for file in sort(fileset("${path.module}/rules", "**/*.yaml")) : filesha256("${path.module}/rules/${file}")])),
    filesha256("${path.module}/rules.sh"),
  ]

  provisioner "local-exec" {
    command = "sh ${path.module}/rules.sh ${scaleway_cockpit_source.metrics.url} /prometheus/config/v1/rules ${path.module}/rules/metrics && sh ${path.module}/rules.sh ${scaleway_cockpit_source.logs.url} /loki/api/v1/rules ${path.module}/rules/logs"

    environment = {
      SCW_SECRET_KEY = var.operator_secret_key
    }
  }

  # After the receivers: the heartbeat, which always fires, never meets a configuration without its
  # own route, which would mail it every minute
  depends_on = [scaleway_cockpit_alert_manager.this, terraform_data.alert_manager]
}

# The webhook of the Discord channel the critical alerts reach beside the mail, an entered secret in
# the provider's region, the project's
data "scaleway_secret_version" "discord" {
  project_id  = var.project_id
  secret_name = var.discord_webhook_secret
  revision    = "latest_enabled"
}

# The token the heartbeat reaches the outside watcher under, a secret production generates and an
# operator copies into Dev's, where the watcher reads it. A new or raised number has a change
# planned here, which puts off reading the token until the apply, once the secrets unit has rotated
# it, as the github unit reads its secrets; otherwise a plan would read the token it replaces.
resource "terraform_data" "heartbeat_token" {
  input = tostring(var.heartbeat_token_version)
}

data "scaleway_secret_version" "heartbeat" {
  project_id  = var.project_id
  secret_name = var.heartbeat_token_secret
  revision    = "latest_enabled"

  depends_on = [terraform_data.heartbeat_token]
}

moved {
  from = terraform_data.discord
  to   = terraform_data.alert_manager
}

# Adds Discord and the outside watcher to the configuration Scaleway writes into the alert manager
# from its contact points, with the operator's own key, as the rules are sent. Scaleway writes that
# configuration again, without them, when the contact points change: they are among the triggers.
resource "terraform_data" "alert_manager" {
  triggers_replace = [
    scaleway_cockpit_alert_manager.this.id,
    sha256(jsonencode(local.alert_emails)),
    sha256(data.scaleway_secret_version.discord.data),
    var.watcher_url,
    sha256(data.scaleway_secret_version.heartbeat.data),
    filesha256("${var.scripts_dir}/cockpit-alert-manager.mjs"),
  ]

  provisioner "local-exec" {
    command = "node ${var.scripts_dir}/cockpit-alert-manager.mjs ${scaleway_cockpit_alert_manager.this.alert_manager_url}"

    environment = {
      SCW_SECRET_KEY      = var.operator_secret_key
      DISCORD_WEBHOOK_URL = base64decode(data.scaleway_secret_version.discord.data)
      WATCHER_URL         = var.watcher_url
      HEARTBEAT_TOKEN     = base64decode(data.scaleway_secret_version.heartbeat.data)
    }
  }

  depends_on = [scaleway_cockpit_alert_manager.this]
}

# Grafana picks up Cockpit's sources, the alert manager and Scaleway's own dashboards only on a
# sync, which scw runs under the operator's profile of the deploy commands. OpenTofu has no action
# blocks for the provider's own sync yet.
resource "terraform_data" "grafana_sync" {
  triggers_replace = [
    scaleway_cockpit_source.logs.id,
    scaleway_cockpit_source.metrics.id,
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

# Where an operator starts: the dashboards of what production runs on, listed by their tags, so
# that one Scaleway adds for such a product shows up with no change here. Scaleway's folder holds
# those of every product, and a sync brings back any taken out of it.
resource "grafana_dashboard" "home" {
  folder      = grafana_folder.opos.uid
  config_json = file("${path.module}/home.json")
}

# The pods' logs by namespace, app and pod, of this source alone, which Argo CD's links open
resource "grafana_dashboard" "pods_logs" {
  folder = grafana_folder.opos.uid
  config_json = templatefile("${path.module}/pods-logs.json.tftpl", {
    source = scaleway_cockpit_source.logs.name
  })
}
