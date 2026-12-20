# The Dev environment: what its k3s cluster runs beside OPOS's workloads, CI's build cache and the
# copy of production's backups among them, the bucket, the mail, the records of its zone and what CI
# reads in GitHub, made from the units of infra/units with the settings of env.yaml
# (docs/adr/0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md). The cluster itself is
# made by hand. The units are generated into .terragrunt-stack on every run and never committed.
# What runs in OPOS's namespace is Argo CD's, from the commit release/dev names.

locals {
  env      = yamldecode(file("env.yaml"))
  cache    = local.env.cache
  watch    = local.env.watch
  mail     = local.env.mail
  files    = local.env.files
  supabase = local.env.supabase
  cluster  = local.env.cluster
  registry = local.env.registry
  release  = local.env.release
  stripe   = local.env.stripe_sandbox

  # The number of each generated secret: a unit that reads one puts off its read until the apply
  # when the number is new or raised
  generated = try(local.env.secrets.generated, {})

  # The addresses of the deployment's services (docs/adr/0034-address-dev-under-dev-opos-land-in-a-dns-zone-of-its-own.md)
  site = local.env.dns.zone
  url = {
    portal = "https://${local.site}"
    panel  = "https://panel.${local.site}"
    api    = "https://api.${local.site}"
    admin  = "https://admin.${local.site}"
  }

  # The ingress controller's class and the issuer of the cluster, shared with its other tenants,
  # which the units that route a host of their own name
  ingress_class = "traefik"
  issuer        = "letsencrypt"

  # A mocked output is allowed in a plan of the whole stack alone, never in an apply's exact plan
  mockable = get_env("DEPLOY_EXACT_PLAN", "") == "true" ? ["init", "validate"] : ["init", "validate", "plan"]
}

unit "secrets" {
  source = "../../units/secrets"
  path   = "secrets"

  values = {
    # The environment's own secrets sit at the root of its project, beside the state's passphrase
    path      = "/"
    entered   = try(local.env.secrets.entered, [])
    generated = local.generated
  }
}

unit "mail" {
  source = "../../units/mail"
  path   = "mail"

  values = {
    zone = local.site
  }
}

# The bucket of uploaded files, in the project the bootstrap made for it alone
unit "files" {
  source = "../../units/files"
  path   = "files"

  values = {
    environment      = "dev"
    files_project_id = local.files.project_id
    bucket           = local.files.bucket
    noncurrent_days  = local.files.noncurrent_days
  }
}

unit "supabase" {
  source = "../../units/supabase"
  path   = "supabase"

  values = {
    ref                = local.supabase.ref
    portal_url         = local.url.portal
    panel_url          = local.url.panel
    api_url            = local.url.api
    secret_key_secret  = local.supabase.secret_key_secret
    secret_key_version = local.supabase.secret_key_version

    secrets = {
      send_email_hook_secret = "send-email-hook-secret"
      google_client_id       = "google-client-id"
      google_client_secret   = "google-client-secret"
    }
  }

  # The values and the access token are read from the secrets
  autoinclude {
    dependencies {
      paths = [unit.secrets.path]
    }
  }
}

unit "registry" {
  source = "../../units/registry"
  path   = "registry"

  values = {
    name = local.registry.name
  }
}

# Every host straight at the server, whose public ports reach the cluster's ingress controller
unit "records" {
  source = "../../units/records"
  path   = "records"

  values = {
    zone   = local.site
    labels = ["", "panel", "api", "admin", "mail", trimsuffix(local.cache.host_rw, ".${local.site}"), trimsuffix(local.cache.host_ro, ".${local.site}"), trimsuffix(local.watch.host, ".${local.site}")]
    ipv4   = local.cluster.ipv4
    ipv6   = try(local.cluster.ipv6, null)
  }
}

# OPOS's namespace and External Secrets' key in the cluster it shares: its add-ons and its Argo CD
# are the cluster's own (docs/adr/0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md)
unit "cluster-tenant" {
  source = "../../units/cluster-tenant"
  path   = "cluster-tenant"

  values = {
    eso_key_secret             = local.env.external_secrets.key_secret
    workloads_namespace        = local.env.deployment.namespace
    external_secrets_namespace = local.cluster.external_secrets_namespace
    argo_cd_namespace          = local.cluster.argo_cd_namespace
  }

  autoinclude {
    # The unit that writes External Secrets' key, an administrator's
    dependency "shared" {
      config_path = unit.shared.path

      mock_outputs                            = { service_access_keys = { external-secrets = "mock" } }
      mock_outputs_allowed_terraform_commands = local.mockable
      mock_outputs_merge_strategy_with_state  = "shallow"
    }

    inputs = {
      eso_access_key = dependency.shared.outputs.service_access_keys["external-secrets"]
    }
  }
}

unit "cluster-config" {
  source = "../../units/cluster-config"
  path   = "cluster-config"

  # The cluster's issuer serves every tenant, and its Argo CD's default project is theirs too
  values = {
    argo_cd_shared = true
    repository_url = "https://github.com/${local.env.github.repository}"
    release_branch = local.release.branch
    release_path   = local.release.path
  }

  autoinclude {
    dependency "cluster_tenant" {
      config_path = unit.cluster-tenant.path

      mock_outputs = {
        secret_store_credentials = { namespace = "external-secrets", name = "mock" }
        workloads_namespace      = "opos"
        argo_cd_namespace        = "argocd"
      }
      mock_outputs_allowed_terraform_commands = local.mockable
    }

    dependency "shared" {
      config_path = unit.shared.path

      mock_outputs                            = { files_access_key = "mock" }
      mock_outputs_allowed_terraform_commands = local.mockable
      mock_outputs_merge_strategy_with_state  = "shallow"
    }

    dependency "files" {
      config_path = unit.files.path

      mock_outputs = {
        endpoint = "https://s3.mock.invalid"
        region   = "mock"
        bucket   = "mock"
      }
      mock_outputs_allowed_terraform_commands = local.mockable
    }

    dependency "registry" {
      config_path = unit.registry.path

      mock_outputs                            = { endpoint = "rg.mock.invalid/mock" }
      mock_outputs_allowed_terraform_commands = local.mockable
    }

    # The plain settings the workloads read (infra/k8s), never a secret; External Secrets renders
    # the secrets from these and Dev's Secret Manager. The API sends every mail to the catcher
    # beside it, without a user and so without TLS (apps/api/src/modules/mail/smtp.ts)
    inputs = {
      secret_store_credentials = dependency.cluster_tenant.outputs.secret_store_credentials
      argo_cd_namespace        = dependency.cluster_tenant.outputs.argo_cd_namespace
      namespace                = dependency.cluster_tenant.outputs.workloads_namespace

      settings = {
        OPOS_ENV          = "dev"
        API_URL           = local.url.api
        PANEL_URL         = local.url.panel
        PORTAL_URL        = local.url.portal
        ADMIN_URL         = local.url.admin
        MAIL_FROM         = local.mail.from
        SMTP_HOST         = "mail"
        SMTP_PORT         = "1025"
        SMTP_USER         = ""
        S3_ENDPOINT       = dependency.files.outputs.endpoint
        S3_REGION         = dependency.files.outputs.region
        S3_BUCKET         = dependency.files.outputs.bucket
        S3_ACCESS_KEY_ID  = dependency.shared.outputs.files_access_key
        SUPABASE_URL      = "https://${local.supabase.ref}.supabase.co"
        SUPABASE_REF      = local.supabase.ref
        DATABASE_HOST     = local.supabase.pooler_host
        DATABASE_POOL_MAX = tostring(local.env.deployment.database_pool_max)

        REGISTRY = dependency.registry.outputs.endpoint
      }
    }
  }
}

unit "cache" {
  source = "../../units/turbo-cache"
  path   = "cache"

  values = {
    image           = local.cache.image
    host_rw         = local.cache.host_rw
    host_ro         = local.cache.host_ro
    token_rw_secret = local.cache.token_rw_secret
    token_ro_secret = local.cache.token_ro_secret
    volume_size     = local.cache.volume_size
    ingress_class   = local.ingress_class
    issuer          = local.issuer
  }

  # The tokens are read from the secrets; the ingress controller and the issuer are the cluster's
  autoinclude {
    dependencies {
      paths = [unit.secrets.path, unit.cluster-config.path]
    }
  }
}

# The outside watcher of production: Gatus, with its one config file
unit "watch" {
  source = "../../units/watch"
  path   = "watch"

  values = {
    image                  = local.watch.image
    host                   = local.watch.host
    heartbeat_token_secret = local.watch.heartbeat_token_secret
    discord_webhook_secret = local.watch.discord_webhook_secret
    ingress_class          = local.ingress_class
    issuer                 = local.issuer
  }

  # The token and the webhook are read from the secrets; the ingress controller and the issuer are
  # the cluster's
  autoinclude {
    dependencies {
      paths = [unit.secrets.path, unit.cluster-config.path]
    }
  }
}

# Dev's copy of production's backups; nothing until enabled in env.yaml
unit "backups-pull" {
  source = "../../units/backups-pull"
  path   = "backups-pull"

  values = {
    image                  = local.env.backups_pull.image
    bucket                 = local.env.backups_pull.bucket
    endpoint               = local.env.backups_pull.endpoint
    bucket_region          = local.env.backups_pull.region
    enabled                = local.env.backups_pull.enabled
    read_access_key_secret = local.env.backups_pull.read_access_key_secret
    read_key_secret        = local.env.backups_pull.read_key_secret
    retention_days         = local.env.backups_pull.retention_days
    volume_size            = local.env.backups_pull.volume_size
  }

  # The key is read from the secrets; the volume is the cluster's
  autoinclude {
    dependencies {
      paths = [unit.secrets.path, unit.cluster-tenant.path]
    }
  }
}

# The cache's environments, and the release job's, which admits develop alone: the key that pushes
# to the registry and the registry's address, the addresses the frontends are built for, and the
# branch and directory of the application of the release, which the job writes with its own token
# (docs/adr/0159-release-dev-as-images-of-ci-that-argo-cd-deploys-from-release-dev.md). The names of
# the environments are those the jobs of .github/workflows/ci.yml enter
unit "github" {
  source = "../../units/github-actions"
  path   = "github"

  values = {
    owner      = split("/", local.env.github.repository)[0]
    repository = split("/", local.env.github.repository)[1]

    environments = {
      "cache-write" = {
        branches  = local.cache.write_branches
        secrets   = { TURBO_TOKEN = local.cache.token_rw_secret }
        variables = { TURBO_API = "https://${local.cache.host_rw}" }
      }
      "cache-read" = {
        secrets   = { TURBO_TOKEN = local.cache.token_ro_secret }
        variables = { TURBO_API = "https://${local.cache.host_ro}" }
      }
      (local.release.environment) = {
        branches = ["develop"]
        variables = {
          RELEASE_BRANCH = local.release.branch
          RELEASE_PATH   = local.release.path
        }
      }
      # The check of Stripe's answers, on a schedule of develop alone, with the sandbox's key
      (local.stripe.environment) = {
        branches = ["develop"]
        secrets  = { STRIPE_SANDBOX_KEY = local.stripe.key_secret }
      }
    }

    secrets = {
      TURBO_REMOTE_CACHE_SIGNATURE_KEY = local.cache.signature_key_secret
    }

    generated = local.generated
  }

  autoinclude {
    # The values are read from the secrets
    dependencies {
      paths = [unit.secrets.path]
    }

    # The release's key to the registry, which the shared unit makes, an administrator's: read
    # through its output, the unit waits for an apply of it that made the key
    dependency "shared" {
      config_path = unit.shared.path

      mock_outputs                            = { service_secrets = { registry-push = local.registry.push_secret } }
      mock_outputs_allowed_terraform_commands = local.mockable
      mock_outputs_merge_strategy_with_state  = "shallow"
    }

    dependency "registry" {
      config_path = unit.registry.path

      mock_outputs                            = { endpoint = "rg.mock.invalid/mock" }
      mock_outputs_allowed_terraform_commands = local.mockable
    }

    inputs = {
      environment_secrets = {
        (local.release.environment) = {
          REGISTRY_PASSWORD = dependency.shared.outputs.service_secrets["registry-push"]
        }
      }
      environment_variables = {
        (local.release.environment) = {
          REGISTRY   = dependency.registry.outputs.endpoint
          API_URL    = local.url.api
          PORTAL_URL = local.url.portal
          PANEL_URL  = local.url.panel
        }
      }
    }
  }
}

# What only an administrator of the organisation applies: the deploy commands leave it out unless
# it is named (mise run deploy:apply dev shared)
unit "shared" {
  source = "../../units/shared"
  path   = "shared"

  values = {
    project          = local.env.scaleway.project
    smtp_secret      = local.mail.smtp_secret
    smtp_key_version = local.mail.smtp_key_version

    files_project_id  = local.files.project_id
    files_key_secret  = local.files.key_secret
    files_key_version = local.files.key_version

    # The registry, beside what every environment's operators keep
    operator_permission_sets = ["ContainerRegistryFullAccess"]

    service_keys = {
      "registry-push" = {
        description     = "Pushes the images of a release of ${local.env.scaleway.project}, from CI's release job"
        permission_sets = ["ContainerRegistryFullAccess"]
        secret          = local.registry.push_secret
        version         = local.registry.key_version
      }
      "registry-pull" = {
        description     = "Pulls the images of ${local.env.scaleway.project}'s releases into its cluster"
        permission_sets = ["ContainerRegistryReadOnly"]
        secret          = local.registry.pull_secret
        version         = local.registry.key_version
      }
      "external-secrets" = {
        description        = "Reads workload secret values of ${local.env.scaleway.project} into its cluster"
        permission_sets    = ["SecretManagerReadOnly"]
        secret_value_names = local.env.external_secrets.workload_secret_names
        secret             = local.env.external_secrets.key_secret
        version            = local.env.external_secrets.key_version
      }
    }
  }
}
