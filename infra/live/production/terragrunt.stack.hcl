# Production: its cluster and what the cluster runs beside OPOS's workloads, the bucket, the backups,
# the mail, the records of its zone and what CI reads in GitHub, made from the units of infra/units
# with the settings of env.yaml (docs/specs/0020-production-deployment.md). The units are generated
# into .terragrunt-stack on every run and never committed. What runs in OPOS's namespace is Argo
# CD's, from the commit release/production names.

locals {
  env      = yamldecode(file("env.yaml"))
  dns      = local.env.dns
  mail     = local.env.mail
  files    = local.env.files
  backups  = local.env.backups
  supabase = local.env.supabase
  cluster  = local.env.cluster
  registry = local.env.registry
  cockpit  = local.env.cockpit
  release  = local.env.release

  # The number of each generated secret: a unit that reads one puts off its read until the apply
  # when the number is new or raised
  generated = try(local.env.secrets.generated, {})

  # Empty until the project is made by hand (infra/SUPABASE.md)
  supabase_ref = try(coalesce(local.supabase.ref), "")

  site = local.dns.zone
  url = {
    portal = "https://${local.site}"
    panel  = "https://panel.${local.site}"
    api    = "https://api.${local.site}"
    admin  = "https://admin.${local.site}"
  }

  # A mocked output is allowed in a plan of the whole stack alone, never in an apply's exact plan
  mockable = get_env("DEPLOY_EXACT_PLAN", "") == "true" ? ["init", "validate"] : ["init", "validate", "plan"]
}

unit "secrets" {
  source = "../../units/secrets"
  path   = "secrets"

  values = {
    path      = "/"
    entered   = try(local.env.secrets.entered, [])
    generated = local.generated
  }
}

# The zone is Cloudflare's, so the dns unit writes the mail's records and waits for the validation
unit "mail" {
  source = "../../units/mail"
  path   = "mail"

  values = {
    zone          = local.site
    write_records = false
  }
}

unit "files" {
  source = "../../units/files"
  path   = "files"

  values = {
    environment      = "production"
    files_project_id = local.files.project_id
    bucket           = local.files.bucket
    noncurrent_days  = local.files.noncurrent_days
  }
}

unit "backups" {
  source = "../../units/backups"
  path   = "backups"

  values = {
    environment        = "production"
    backups_project_id = local.backups.project_id
    bucket             = local.backups.bucket
    retention_days     = local.backups.retention_days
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
    metrics_key_secret = local.supabase.metrics_key_secret

    secrets = {
      send_email_hook_secret = "send-email-hook-secret"
      google_client_id       = "google-client-id"
      google_client_secret   = "google-client-secret"
    }
  }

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

unit "cluster" {
  source = "../../units/cluster"
  path   = "cluster"

  values = {
    environment                   = "production"
    name                          = local.cluster.name
    region                        = local.cluster.region
    zone                          = local.cluster.zone
    kubernetes_version            = local.cluster.kubernetes_version
    node_type                     = local.cluster.node_type
    node_count                    = local.cluster.node_count
    root_volume_size_in_gb        = local.cluster.root_volume_size_in_gb
    private_network_subnet        = local.cluster.private_network_subnet
    maintenance_window_day        = local.cluster.maintenance_window_day
    maintenance_window_start_hour = local.cluster.maintenance_window_start_hour
  }
}

unit "cockpit" {
  source = "../../units/cockpit"
  path   = "cockpit"

  values = {
    name               = local.cluster.name
    region             = local.cluster.region
    log_retention_days = local.cockpit.log_retention_days
    alert_products     = local.cockpit.alert_products
    alert_emails       = compact([local.env.operators.email])
    # More addresses, entered as a secret is: a person's address never enters the repository
    alert_emails_secret = local.cockpit.alert_emails_secret
    # The webhook of the Discord channel the critical alerts reach, entered as well
    discord_webhook_secret = local.cockpit.discord_webhook_secret
    # The watcher outside production, which the heartbeat reaches, and the token it is sent under
    watcher_url            = local.cockpit.watcher_url
    heartbeat_token_secret = local.cockpit.heartbeat_token_secret
    # Its number, whose raise puts the token's read off until the apply
    heartbeat_token_version = local.generated[local.cockpit.heartbeat_token_secret]
  }

  autoinclude {
    # The heartbeat's token is generated by the secrets unit, which comes first
    dependencies {
      paths = [unit.secrets.path]
    }
  }
}

unit "dns" {
  source = "../../units/dns"
  path   = "dns"

  values = {
    zone                    = local.site
    zone_id                 = local.env.cloudflare.zone_id
    host_labels             = local.dns.hosts
    spf_includes            = local.env.cloudflare.spf_includes
    delegated_label         = local.dns.delegated
    delegation_name_servers = local.dns.delegated_name_servers
    # The addresses the zone's mail reaches, entered as a secret is: a person's address never
    # enters the repository
    forward_to_secret = local.env.cloudflare.forward_to_secret
  }

  autoinclude {
    # The token and the addresses are read from the secrets
    dependencies {
      paths = [unit.secrets.path]
    }

    dependency "mail" {
      config_path = unit.mail.path

      mock_outputs = {
        domain_id = "fr-par/mock"
        records = {
          spf_config   = "include:_spf.mock.invalid"
          dkim_name    = "mock._domainkey.opos.land."
          dkim_config  = "mock"
          dmarc_name   = "_dmarc.opos.land."
          dmarc_config = "v=DMARC1; p=none"
        }
      }
      mock_outputs_allowed_terraform_commands = local.mockable
    }

    dependency "cluster" {
      config_path = unit.cluster.path

      mock_outputs                            = { ingress_ip_address = "192.0.2.1" }
      mock_outputs_allowed_terraform_commands = local.mockable
      mock_outputs_merge_strategy_with_state  = "shallow"
    }

    inputs = {
      ingress_ip_address = dependency.cluster.outputs.ingress_ip_address
      tem_domain_id      = dependency.mail.outputs.domain_id
      tem_spf_config     = dependency.mail.outputs.records.spf_config
      tem_dkim_name      = dependency.mail.outputs.records.dkim_name
      tem_dkim_config    = dependency.mail.outputs.records.dkim_config
      tem_dmarc_name     = dependency.mail.outputs.records.dmarc_name
      tem_dmarc_config   = dependency.mail.outputs.records.dmarc_config
    }
  }
}

unit "cluster-addons" {
  source = "../../units/cluster-addons"
  path   = "cluster-addons"

  values = {
    cluster_name        = local.cluster.name
    charts              = local.cluster.charts
    load_balancer_type  = local.cluster.load_balancer_type
    eso_key_secret      = local.env.external_secrets.key_secret
    workloads_namespace = local.env.deployment.namespace
    log_namespaces      = local.cockpit.log_namespaces
    supabase_ref        = local.supabase.ref

    # The key the agent reads Supabase's metrics with, which the supabase unit writes
    supabase_metrics_key_secret = local.supabase.metrics_key_secret

    # Each host the agent probes, the API at its readiness check
    probe_urls = {
      api    = "${local.url.api}/health"
      portal = local.url.portal
      panel  = local.url.panel
      admin  = local.url.admin
      # The outside watcher on Dev, which watches production in turn
      watch = "${local.cockpit.watcher_url}/health"
    }
  }

  autoinclude {
    # The key of Supabase's metrics is read from the secret the supabase unit writes
    dependencies {
      paths = [unit.supabase.path]
    }

    dependency "cluster" {
      config_path = unit.cluster.path

      mock_outputs = {
        apiserver_url          = "https://mock.invalid:6443"
        cluster_ca_certificate = "bW9jaw=="
        ingress_ip_id          = "mock"
        zone                   = "nl-ams-1"
        private_network_subnet = "172.16.16.0/22"
      }
      mock_outputs_allowed_terraform_commands = local.mockable
    }

    # The unit that writes External Secrets' key, an administrator's
    dependency "shared" {
      config_path = unit.shared.path

      mock_outputs                            = { service_access_keys = { external-secrets = "mock" } }
      mock_outputs_allowed_terraform_commands = local.mockable
      mock_outputs_merge_strategy_with_state  = "shallow"
    }

    dependency "cockpit" {
      config_path = unit.cockpit.path

      mock_outputs = {
        logs_push_url      = "https://mock.invalid/loki/api/v1/push"
        metrics_push_url   = "https://mock.invalid/api/v1/push"
        agent_token        = "mock"
        logs_dashboard_url = "https://mock.invalid/d/opos-pods-logs/opos-pods-logs"
      }
      mock_outputs_allowed_terraform_commands = local.mockable
    }

    inputs = {
      apiserver_url          = dependency.cluster.outputs.apiserver_url
      cluster_ca_certificate = dependency.cluster.outputs.cluster_ca_certificate
      ingress_ip_id          = dependency.cluster.outputs.ingress_ip_id
      ingress_zone           = dependency.cluster.outputs.zone
      private_network_subnet = dependency.cluster.outputs.private_network_subnet
      eso_access_key         = dependency.shared.outputs.service_access_keys["external-secrets"]
      logs_push_url          = dependency.cockpit.outputs.logs_push_url
      metrics_push_url       = dependency.cockpit.outputs.metrics_push_url
      agent_token            = dependency.cockpit.outputs.agent_token
      logs_dashboard_url     = dependency.cockpit.outputs.logs_dashboard_url
    }
  }
}

unit "cluster-config" {
  source = "../../units/cluster-config"
  path   = "cluster-config"

  values = {
    acme_email     = local.env.operators.email
    ingress_class  = "traefik"
    repository_url = "https://github.com/${local.env.github.repository}"
    release_branch = local.release.branch
    release_path   = local.release.path
  }

  autoinclude {
    dependency "cluster" {
      config_path = unit.cluster.path

      mock_outputs = {
        apiserver_url          = "https://mock.invalid:6443"
        cluster_ca_certificate = "bW9jaw=="
      }
      mock_outputs_allowed_terraform_commands = local.mockable
    }

    dependency "cluster_addons" {
      config_path = unit.cluster-addons.path

      mock_outputs = {
        secret_store_credentials = { namespace = "external-secrets", name = "mock" }
        workloads_namespace      = "opos"
        argo_cd_namespace        = "argocd"
      }
      mock_outputs_allowed_terraform_commands = local.mockable
    }

    dependency "shared" {
      config_path = unit.shared.path

      mock_outputs = {
        files_access_key    = "mock"
        smtp_key            = "mock"
        service_access_keys = { backups-write = "mock", files-backup-read = "mock" }
      }
      mock_outputs_allowed_terraform_commands = local.mockable
      mock_outputs_merge_strategy_with_state  = "shallow"
    }

    dependency "mail" {
      config_path = unit.mail.path

      mock_outputs = {
        smtp_host = "smtp.mock.invalid"
        smtp_port = 2465
        smtp_user = "mock"
      }
      mock_outputs_allowed_terraform_commands = local.mockable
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

    dependency "backups" {
      config_path = unit.backups.path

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
    # the secrets and the database's URLs from these and production's Secret Manager
    inputs = {
      apiserver_url            = dependency.cluster.outputs.apiserver_url
      cluster_ca_certificate   = dependency.cluster.outputs.cluster_ca_certificate
      secret_store_credentials = dependency.cluster_addons.outputs.secret_store_credentials
      argo_cd_namespace        = dependency.cluster_addons.outputs.argo_cd_namespace
      namespace                = dependency.cluster_addons.outputs.workloads_namespace

      settings = {
        OPOS_ENV          = "production"
        API_URL           = local.url.api
        PANEL_URL         = local.url.panel
        PORTAL_URL        = local.url.portal
        ADMIN_URL         = local.url.admin
        MAIL_FROM         = local.mail.from
        SMTP_HOST         = dependency.mail.outputs.smtp_host
        SMTP_PORT         = tostring(dependency.mail.outputs.smtp_port)
        SMTP_USER         = dependency.mail.outputs.smtp_user
        S3_ENDPOINT       = dependency.files.outputs.endpoint
        S3_REGION         = dependency.files.outputs.region
        S3_BUCKET         = dependency.files.outputs.bucket
        S3_ACCESS_KEY_ID  = dependency.shared.outputs.files_access_key
        SUPABASE_URL      = "https://${local.supabase_ref}.supabase.co"
        SUPABASE_REF      = local.supabase.ref
        DATABASE_HOST     = local.supabase.pooler_host
        DATABASE_POOL_MAX = tostring(local.env.deployment.database_pool_max)

        BACKUP_ENDPOINT      = dependency.backups.outputs.endpoint
        BACKUP_REGION        = dependency.backups.outputs.region
        BACKUP_BUCKET        = dependency.backups.outputs.bucket
        BACKUP_ACCESS_KEY_ID = dependency.shared.outputs.service_access_keys["backups-write"]
        BACKUP_RECIPIENT     = try(coalesce(local.backups.recipient), "")

        FILES_BACKUP_ACCESS_KEY_ID = dependency.shared.outputs.service_access_keys["files-backup-read"]

        REGISTRY = dependency.registry.outputs.endpoint
      }
    }
  }
}

# The release job's environment, which admits main alone and waits for a repository
# administrator: the key that pushes to the registry and the registry's address, and the release
# App's key and client, which write release/production and the release's tags
unit "github" {
  source = "../../units/github-actions"
  path   = "github"

  values = {
    owner      = split("/", local.env.github.repository)[0]
    repository = split("/", local.env.github.repository)[1]

    environments = {
      (local.release.environment) = {
        branches = ["main"]
        reviewed = true
        secrets = {
          RELEASE_APP_PRIVATE_KEY = local.env.github.release_app.key_secret
        }
        variables = { RELEASE_APP_CLIENT_ID = local.env.github.release_app.client_id }
      }
    }

    secrets   = {}
    generated = local.generated
  }

  autoinclude {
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
          REGISTRY       = dependency.registry.outputs.endpoint
          API_URL        = local.url.api
          PORTAL_URL     = local.url.portal
          PANEL_URL      = local.url.panel
          RELEASE_BRANCH = local.release.branch
          RELEASE_PATH   = local.release.path
        }
      }
    }
  }
}

# What only an administrator of the organisation applies: the deploy commands leave it out unless
# it is named (mise run deploy:apply production shared)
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

    backups_project_id = local.backups.project_id

    # The cluster, its Private Network and load balancer, the registry and Cockpit, beside what
    # every environment's operators keep
    operator_permission_sets = [
      "KubernetesFullAccess",
      "KubernetesSystemMastersGroupAccess",
      "ContainerRegistryFullAccess",
      "VPCFullAccess",
      "PrivateNetworksFullAccess",
      "IPAMFullAccess",
      "LoadBalancersFullAccess",
      "InstancesReadOnly",
      "ObservabilityFullAccess",
    ]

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
      # It reads back what it wrote, which rclone asks of an upload of unknown size, and deletes
      # nothing (docs/adr/0162-let-the-backups-key-read-back-what-it-uploads.md)
      "backups-write" = {
        description     = "Writes the dumps of ${local.env.scaleway.project} into its backups bucket"
        permission_sets = ["ObjectStorageObjectsWrite", "ObjectStorageObjectsRead"]
        project_id      = local.backups.project_id
        secret          = local.backups.write_secret
        version         = local.backups.key_version
      }
      "backups-read" = {
        description     = "Reads the dumps of ${local.env.scaleway.project} for Dev's server, which keeps a copy"
        permission_sets = ["ObjectStorageObjectsRead", "ObjectStorageBucketsRead"]
        project_id      = local.backups.project_id
        secret          = local.backups.read_secret
        version         = local.backups.key_version
      }
      "files-backup-read" = {
        description     = "Reads the uploaded files of ${local.env.scaleway.project} for the backup, which archives them into the backups bucket"
        permission_sets = ["ObjectStorageObjectsRead", "ObjectStorageBucketsRead"]
        project_id      = local.files.project_id
        secret          = local.backups.files_read_secret
        version         = local.backups.key_version
      }
    }
  }
}
