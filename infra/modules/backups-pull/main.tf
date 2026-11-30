# Dev's copy of production's backups on the Coolify server
# (docs/adr/0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md,
# docs/specs/0017-production-deployment.md, B2). Production holds no credential to this server: the
# server reads the bucket with a key of production's that only reads it, which an operator of both
# environments enters here. Until production's key is written into env.yaml, the unit makes
# nothing, so Dev's applies go on before production exists.

locals {
  enabled = var.read_access_key != ""
}

resource "coolify_environment" "this" {
  count = local.enabled ? 1 : 0

  project_uuid = var.coolify_project_uuid
  name         = var.environment
}

resource "coolify_service" "this" {
  count = local.enabled ? 1 : 0

  name             = "backups-pull"
  description      = "Dev's copy of production's backups, managed by OpenTofu"
  project_uuid     = var.coolify_project_uuid
  environment_uuid = coolify_environment.this[0].uuid
  server_uuid      = var.server_uuid

  docker_compose_raw = templatefile("${path.module}/compose.yaml.tftpl", {
    image          = var.image
    bucket         = var.bucket
    endpoint       = trimprefix(var.endpoint, "https://")
    region         = var.bucket_region
    retention_days = var.retention_days
  })

  # Started below, once its key is set
  instant_deploy = false
}

# The value passes through this unit's encrypted state on its way to Coolify
data "scaleway_secret_version" "read_key" {
  count = local.enabled ? 1 : 0

  project_id  = var.project_id
  region      = var.region
  secret_name = var.read_key_secret
  revision    = "latest_enabled"
}

resource "coolify_envs_bulk" "key" {
  count = local.enabled ? 1 : 0

  resource_type = "service"
  resource_uuid = coolify_service.this[0].uuid
  variables = {
    BACKUPS_ACCESS_KEY_ID     = var.read_access_key
    BACKUPS_SECRET_ACCESS_KEY = base64decode(data.scaleway_secret_version.read_key[0].data)
  }
}

# Starts the service the first time and again whenever its compose file or its key changes
resource "coolify_resource_action" "restart" {
  count = local.enabled ? 1 : 0

  resource_type = "service"
  resource_uuid = coolify_service.this[0].uuid
  action        = "restart"

  triggers = {
    config = coolify_service.this[0].config_hash
    key    = data.scaleway_secret_version.read_key[0].created_at
  }

  depends_on = [coolify_envs_bulk.key]
}
