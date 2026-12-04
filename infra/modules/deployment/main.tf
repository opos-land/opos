# The deployment of the environment: the compose file of infra/docker built by Coolify from the
# head of a branch, with its variables and a host per service in the environment's zone. OpenTofu owns the configuration and
# never which commit runs; CI releases (docs/adr/0038-release-dev-from-ci-and-change-its-infrastructure-from-an-operators-machine.md).

locals {
  hosts = merge(
    {
      portal = var.zone
      panel  = "panel.${var.zone}"
      api    = "api.${var.zone}"
      admin  = "admin.${var.zone}"
    },
    # The inbox page of the mail it catches
    var.catch_mail ? { mail = "mail.${var.zone}" } : {},
  )
  # The hosts Coolify takes now
  routed = { for service, host in local.hosts : service => host if contains(var.loaded_services, service) }

  # The address of each service
  url = { for service, host in local.hosts : service => "https://${host}" }
}

resource "coolify_environment" "this" {
  project_uuid = var.coolify_project_uuid
  name         = var.name
}

resource "coolify_application" "this" {
  name             = "opos"
  description      = "The deployment of OPOS at ${var.zone}, managed by OpenTofu"
  project_uuid     = var.coolify_project_uuid
  environment_uuid = coolify_environment.this.uuid
  server_uuid      = var.server_uuid

  git_repository          = var.repository
  git_branch              = var.branch
  build_pack              = "dockercompose"
  base_directory          = "/"
  docker_compose_location = "/infra/docker/compose.yaml"
  ports_exposes           = "3001"

  # Coolify reads the compose file from the repository during a deployment and drops the host of a
  # service it has not read yet: only the services of loaded_services get theirs. No host names a
  # port: the proxy routes to the one a service exposes in the compose file, and Coolify hands back
  # no port it was given, which the provider then takes for a change. Written as Coolify hands it
  # back, name before domain and the services in order: jsonencode sorts the keys, and the provider
  # plans that difference as a change it then sends no field for, which Coolify refuses
  docker_compose_domains = length(local.routed) == 0 ? null : format("[%s]", join(",", [
    for service, host in local.routed : format("{\"name\":%q,\"domain\":%q}", service, "https://${host}")
  ]))

  autogenerate_domain    = false
  is_force_https_enabled = true
  # CI releases, once the checks passed, by a push to Coolify's webhook of the application signed
  # with this secret; the webhook takes a push only while auto deploy is on. The repository sends
  # Coolify nothing, so a push alone deploys nothing
  is_auto_deploy_enabled       = true
  manual_webhook_secret_github = local.secret.release_webhook_secret
  instant_deploy               = false
}

# The markers of the values other units write, and the number of each generated secret read here.
# A new, changed or mocked marker has a change planned here, which puts off reading the secrets
# until the apply, once those units have written them; otherwise the secrets are read during the
# plan, which fails on a secret the secrets unit has not made yet and reads a rotated one's version
# before it.
resource "terraform_data" "produced" {
  input = merge(var.produced, {
    for name in values(var.secrets) : name => tostring(var.generated[name]) if contains(keys(var.generated), name)
  })
}

# The values pass through this unit's encrypted state on their way to Coolify
data "scaleway_secret_version" "this" {
  for_each = var.secrets

  project_id  = var.project_id
  region      = var.region
  secret_name = each.value
  revision    = "latest_enabled"

  depends_on = [terraform_data.produced]
}

locals {
  secret = { for key, version in data.scaleway_secret_version.this : key => base64decode(version.data) }

  # Supavisor's session mode, over IPv4; it tells the project from the user, the role followed by
  # the project's reference (docs/adr/0115-reach-postgres-through-supavisors-session-mode-with-verified-tls.md)
  database = "${var.supabase_pooler_host}:5432/postgres?sslmode=verify-full"

  # The API sends to the catcher of the compose file, which takes no credentials, or through the
  # mail unit's relay
  smtp = {
    catcher = { SMTP_HOST = "mail", SMTP_PORT = "1025" }
    relay = {
      SMTP_HOST = var.smtp_host
      SMTP_PORT = tostring(var.smtp_port)
      SMTP_USER = var.smtp_user
      SMTP_PASS = local.secret.smtp_password
    }
  }[var.catch_mail ? "catcher" : "relay"]

  environment = merge(local.smtp, {
    OPOS_ENV = "dev"
    # The tools run the seed after the database steps; the seed refuses any OPOS_ENV but dev
    OPOS_SEED = tostring(var.seed)

    DATABASE_MIGRATION_URL   = "postgres://postgres.${var.supabase_ref}:${urlencode(local.secret.supabase_db_password)}@${local.database}"
    DATABASE_URL             = "postgres://opos_app.${var.supabase_ref}:${urlencode(local.secret.opos_app_password)}@${local.database}"
    DATABASE_GLOBAL_URL      = "postgres://opos_app_global.${var.supabase_ref}:${urlencode(local.secret.opos_app_global_password)}@${local.database}"
    DATABASE_ADMIN_URL       = "postgres://opos_admin.${var.supabase_ref}:${urlencode(local.secret.opos_admin_password)}@${local.database}"
    OPOS_APP_PASSWORD        = local.secret.opos_app_password
    OPOS_APP_GLOBAL_PASSWORD = local.secret.opos_app_global_password
    OPOS_ADMIN_PASSWORD      = local.secret.opos_admin_password

    SUPABASE_URL        = "https://${var.supabase_ref}.supabase.co"
    SUPABASE_SECRET_KEY = local.secret.supabase_secret_key
    # The generated value is lowercase letters and digits, which base64 reads as it stands
    SEND_EMAIL_HOOK_SECRET = "v1,whsec_${local.secret.send_email_hook_secret}"
    INVITE_SECRET          = local.secret.invite_secret
    # Seals the credentials of the conventions' payment provider accounts; the API alone holds it
    PAYMENT_CREDENTIALS_KEY = local.secret.payment_credentials_key

    API_URL    = local.url.api
    PANEL_URL  = local.url.panel
    PORTAL_URL = local.url.portal
    ADMIN_URL  = local.url.admin

    MAIL_FROM = var.mail_from

    # The files unit's bucket, opened by the shared unit's key alone
    S3_ENDPOINT          = var.files.endpoint
    S3_REGION            = var.files.region
    S3_BUCKET            = var.files.bucket
    S3_ACCESS_KEY_ID     = var.files.access_key
    S3_SECRET_ACCESS_KEY = local.secret.files_secret_key
    # imgproxy reads its key and salt as hex: the generated value's SHA-256, 32 bytes
    IMGPROXY_KEY  = sha256(local.secret.imgproxy_key)
    IMGPROXY_SALT = sha256(local.secret.imgproxy_salt)

    BASIC_AUTH_PASSWORD = local.secret.basic_auth_password
  })

  # What the build arguments of the compose file read: the frontends are built for the API's
  # address, and the panel for the portal's, which it links
  build_variables = ["API_URL", "PORTAL_URL"]
}

resource "coolify_environment_variable" "this" {
  for_each = toset(keys(local.environment))

  application_uuid = coolify_application.this.uuid
  key              = each.key
  value            = local.environment[each.key]
  # Taken as written: a $ in a password stays a $
  is_literal = true
  is_build   = contains(local.build_variables, each.key)
  is_runtime = true
  is_preview = false
}

# Deploys the head of the branch when the deployment is new and whenever its configuration, a value
# or the branch changes; a new commit alone is CI's to release
resource "coolify_deployment" "this" {
  application_uuid    = coolify_application.this.uuid
  wait_for_completion = true

  triggers = {
    configuration = sha256(jsonencode([local.environment, coolify_application.this.docker_compose_domains, var.branch]))
  }

  timeouts = {
    create = "30m"
  }

  depends_on = [coolify_environment_variable.this]
}

data "scaleway_domain_zone" "this" {
  project_id = var.project_id
  domain     = var.zone
}

# Straight at the server: Coolify's proxy answers Let's Encrypt's HTTP challenge on these names
locals {
  records = merge(
    { for service, host in local.hosts : "${service}/A" => { host = host, type = "A", data = var.ipv4 } },
    var.ipv6 == null ? {} : {
      for service, host in local.hosts : "${service}/AAAA" => { host = host, type = "AAAA", data = var.ipv6 }
    },
  )
}

resource "scaleway_domain_record" "this" {
  for_each = local.records

  project_id = var.project_id
  dns_zone   = data.scaleway_domain_zone.this.id
  # The portal's record sits at the zone's apex, whose name is empty
  name = each.value.host == var.zone ? "" : trimsuffix(each.value.host, ".${var.zone}")
  type = each.value.type
  data = each.value.data
  ttl  = 300
}
