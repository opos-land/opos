# What an environment's cluster runs beside OPOS's workloads, each a Helm chart at an exact version
# (docs/specs/0020-production-deployment.md, W1): the ingress controller, cert-manager, External
# Secrets with its key, Argo CD and, where Cockpit watches the cluster, the agent that ships the
# pods' logs and the metrics the alerts read to Cockpit, with the two exporters it scrapes. An
# install or upgrade that fails is rolled back, so that the next apply starts clean. The resources
# that need their kinds, the issuer, the secret store and Argo CD's root application, are the
# cluster-config unit's.
#
# Production's Kapsule cluster has two nodes behind Scaleway's load balancer, and Cockpit watches
# it. Dev's k3s cluster, one VM on the team's Proxmox server, has neither: its ingress controller
# answers on the VM's ports through k3s's own load balancer, and nothing ships its logs
# (docs/adr/0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md).

locals {
  # Whether the ingress controller sits behind Scaleway's load balancer, on two nodes
  load_balanced = var.ingress_ip_id != null
  # Whether Cockpit watches the cluster
  observed = var.logs_push_url != null
  logs_url = local.observed ? var.logs_dashboard_url : ""

  # Argo CD's links to the dashboard of the pods' logs in Cockpit's Grafana: a pod's own, a
  # workload's by the app its pods carry, the application's by its namespace
  # (https://argo-cd.readthedocs.io/en/stable/operator-manual/deep_links/)
  logs_links = {
    resource = [
      {
        title = "Logs in Cockpit"
        url   = "${local.logs_url}?var-namespace={{.resource.metadata.namespace}}&var-app=$__all&var-pod={{.resource.metadata.name}}"
        if    = "resource.kind == \"Pod\""
      },
      {
        title = "Logs in Cockpit"
        url   = "${local.logs_url}?var-namespace={{.resource.metadata.namespace}}&var-app={{index .resource.spec.template.metadata.labels \"app.kubernetes.io/name\"}}&var-pod=$__all"
        if    = "resource.kind in [\"Deployment\", \"Job\"]"
      },
    ]
    application = [
      {
        title = "Logs in Cockpit"
        url   = "${local.logs_url}?var-namespace={{.app.spec.destination.namespace}}&var-app=$__all&var-pod=$__all"
      },
    ]
  }

  # Two of each, one on each node, so a node lost leaves one answering
  traefik_spread = {
    topologySpreadConstraints = [{
      maxSkew           = 1
      topologyKey       = "kubernetes.io/hostname"
      whenUnsatisfiable = "ScheduleAnyway"
      labelSelector     = { matchLabels = { "app.kubernetes.io/name" = "traefik" } }
    }]
  }

  # Behind the load balancer, made by Kapsule for the Service at the reserved IP, which speaks the
  # PROXY protocol to the ingress controller over the Private Network, so the visitor's address
  # arrives whatever hop the packet took; the header is trusted from that subnet alone. Or on the
  # VM's ports 80 and 443 through k3s's own load balancer, which the Proxmox host forwards its
  # public ports to: a local policy keeps the visitor's address, which the host's forward keeps.
  # Helm merges these values over the common ones below.
  traefik_placement = local.load_balanced ? yamlencode(merge(local.traefik_spread, {
    deployment          = { replicas = 2 }
    podDisruptionBudget = { enabled = true, minAvailable = 1 }
    service = {
      annotations = {
        "service.beta.kubernetes.io/scw-loadbalancer-ip-ids"            = var.ingress_ip_id
        "service.beta.kubernetes.io/scw-loadbalancer-zone"              = var.ingress_zone
        "service.beta.kubernetes.io/scw-loadbalancer-type"              = var.load_balancer_type
        "service.beta.kubernetes.io/scw-loadbalancer-proxy-protocol-v2" = "true"
        # Traffic from inside the cluster to a host goes through the load balancer too, which adds
        # the PROXY header the entry points expect
        "service.beta.kubernetes.io/scw-loadbalancer-use-hostname" = "true"
      }
    }
    ports = {
      web       = { proxyProtocol = { trustedIPs = [var.private_network_subnet] } }
      websecure = { proxyProtocol = { trustedIPs = [var.private_network_subnet] } }
    }
    })) : yamlencode({
    deployment = { replicas = 1 }
    service    = { spec = { externalTrafficPolicy = "Local" } }
  })

  # The namespaces whose pods' logs Cockpit gets
  log_namespaces = coalesce(var.log_namespaces, [])
}

# The ingress controller: a client's own X-Forwarded-For is dropped, and the API trusts the one hop
# that sets it (apps/api/src/app.ts).
resource "helm_release" "traefik" {
  name             = "traefik"
  repository       = "https://traefik.github.io/charts"
  chart            = "traefik"
  version          = var.charts.traefik
  namespace        = "traefik"
  create_namespace = true
  wait             = true
  atomic           = true

  values = [yamlencode({
    ingressClass = { enabled = true, isDefaultClass = true, name = "traefik" }
    ports = {
      web = {
        forwardedHeaders = { trustedIPs = [] }
        # Below every router, so that cert-manager's solvers answer Let's Encrypt's tokens over
        # http: by default the redirect outranks them and sends the token's request to https
        http = {
          redirections = {
            entryPoint = { to = "websecure", scheme = "https", permanent = true, priority = 1 }
          }
        }
      }
      websecure = {
        forwardedHeaders = { trustedIPs = [] }
      }
    }
    ingressRoute = { dashboard = { enabled = false } }
    log          = { format = "json" }
    accessLog    = { enabled = true, format = "json" }
  }), local.traefik_placement]
}

resource "helm_release" "cert_manager" {
  name             = "cert-manager"
  repository       = "https://charts.jetstack.io"
  chart            = "cert-manager"
  version          = var.charts.cert_manager
  namespace        = "cert-manager"
  create_namespace = true
  wait             = true
  atomic           = true

  values = [yamlencode({
    crds = { enabled = true, keep = true }
  })]
}

# External Secrets reads the secrets of production's project with a key that may do nothing else
# (docs/adr/0121-keep-every-secret-in-scaleway-secret-manager-and-read-productions-into-its-cluster-through-external-secrets.md).
# Its namespace runs nothing else, since whoever reads the namespace's secrets reads that key.
resource "helm_release" "external_secrets" {
  name             = "external-secrets"
  repository       = "https://charts.external-secrets.io"
  chart            = "external-secrets"
  version          = var.charts.external_secrets
  namespace        = "external-secrets"
  create_namespace = true
  wait             = true
  atomic           = true

  values = [yamlencode({ installCRDs = true })]
}

data "scaleway_secret_version" "eso" {
  project_id  = var.project_id
  region      = var.region
  secret_name = var.eso_key_secret
  revision    = "latest_enabled"
}

resource "kubernetes_secret_v1" "eso" {
  metadata {
    name      = "scaleway-secret-manager"
    namespace = helm_release.external_secrets.namespace
  }

  data = {
    "access-key"        = var.eso_access_key
    "secret-access-key" = base64decode(data.scaleway_secret_version.eso.data)
  }
}

# Argo CD deploys what infra/k8s describes at the commit release/production names
# (docs/adr/0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md). It
# reads the public repository with no credential; its web view is reached by a port-forward alone.
resource "helm_release" "argo_cd" {
  name             = "argo-cd"
  repository       = "https://argoproj.github.io/argo-helm"
  chart            = "argo-cd"
  version          = var.charts.argo_cd
  namespace        = "argocd"
  create_namespace = true
  wait             = true
  atomic           = true

  values = [yamlencode({
    dex           = { enabled = false }
    notifications = { enabled = false }
    # The state of each application, which the alerts read
    controller = { metrics = { enabled = true } }
    configs = {
      params = { "server.insecure" = true }
      # The links to the logs where Cockpit has them
      cm = merge(
        {
          "admin.enabled"          = true
          "timeout.reconciliation" = "120s"
        },
        {
          for key, links in {
            "resource.links"    = local.logs_links.resource
            "application.links" = local.logs_links.application
          } : key => yamlencode(links) if local.observed
        },
      )
    }
  })]
}

# OPOS's workloads, which Argo CD deploys; made here so that the agent's rules can name it
resource "kubernetes_namespace_v1" "opos" {
  metadata {
    name = var.workloads_namespace
  }
}

# The pods' logs and the metrics the alerts read, pushed to Cockpit with a token that writes them
# alone (docs/adr/0157-alert-on-production-from-metrics-and-logs-pushed-to-cockpit.md)
resource "kubernetes_namespace_v1" "alloy" {
  count = local.observed ? 1 : 0

  metadata {
    name = "alloy"
  }
}

# The key Supabase's metrics are read with, made for them alone by the supabase unit
data "scaleway_secret_version" "supabase_metrics" {
  count = local.observed ? 1 : 0

  project_id  = var.project_id
  region      = var.region
  secret_name = var.supabase_metrics_key_secret
  revision    = "latest_enabled"
}

resource "kubernetes_secret_v1" "alloy" {
  count = local.observed ? 1 : 0

  metadata {
    name      = "cockpit"
    namespace = kubernetes_namespace_v1.alloy[0].metadata[0].name
  }

  data = {
    COCKPIT_LOKI_PUSH_URL    = var.logs_push_url
    COCKPIT_METRICS_PUSH_URL = var.metrics_push_url
    COCKPIT_TOKEN            = var.agent_token
    SUPABASE_METRICS_KEY     = base64decode(data.scaleway_secret_version.supabase_metrics[0].data)
  }
}

# The state of the cluster's objects the alerts read: its workloads, jobs and nodes, never a
# secret or a config map
resource "helm_release" "kube_state_metrics" {
  count = local.observed ? 1 : 0

  name       = "kube-state-metrics"
  repository = "https://prometheus-community.github.io/helm-charts"
  chart      = "kube-state-metrics"
  version    = var.charts.kube_state_metrics
  namespace  = kubernetes_namespace_v1.alloy[0].metadata[0].name
  wait       = true
  atomic     = true

  values = [yamlencode({
    collectors = ["cronjobs", "deployments", "jobs", "nodes", "pods"]
  })]
}

# Each node's memory and disk, read from its /proc, /sys and root mounted read-only; on the pod's
# own network, so that no port opens on the node's addresses (docs/specs/0020-production-deployment.md, P2)
resource "helm_release" "node_exporter" {
  count = local.observed ? 1 : 0

  name       = "node-exporter"
  repository = "https://prometheus-community.github.io/helm-charts"
  chart      = "prometheus-node-exporter"
  version    = var.charts.node_exporter
  namespace  = kubernetes_namespace_v1.alloy[0].metadata[0].name
  wait       = true
  atomic     = true

  values = [yamlencode({
    hostNetwork = false
    hostPID     = false
  })]
}

resource "helm_release" "alloy" {
  count = local.observed ? 1 : 0

  name       = "alloy"
  repository = "https://grafana.github.io/helm-charts"
  chart      = "alloy"
  version    = var.charts.alloy
  namespace  = kubernetes_namespace_v1.alloy[0].metadata[0].name
  wait       = true
  atomic     = true

  # The chart writes its rules into each namespace it ships, which must exist first
  depends_on = [
    helm_release.traefik,
    helm_release.cert_manager,
    helm_release.external_secrets,
    helm_release.argo_cd,
    kubernetes_namespace_v1.opos,
  ]

  lifecycle {
    precondition {
      condition = alltrue([for ns in local.log_namespaces : contains([
        helm_release.traefik.namespace,
        helm_release.cert_manager.namespace,
        helm_release.external_secrets.namespace,
        helm_release.argo_cd.namespace,
        kubernetes_namespace_v1.opos.metadata[0].name,
      ], ns)])
      error_message = "Each namespace whose logs are shipped is one this unit makes."
    }
  }

  values = [yamlencode({
    # One reader of every pod's log through the API, so no line is sent twice
    # The agent reads the secret's push URLs and token when it starts alone: their hash on the pod
    # starts it again once Cockpit replaces the token or a URL changes. A hash tells nothing of a
    # random token, so the plan may show it
    controller = {
      type     = "deployment"
      replicas = 1
      podAnnotations = {
        "checksum/cockpit" = nonsensitive(sha256(jsonencode(kubernetes_secret_v1.alloy[0].data)))
      }
    }
    # The chart's own rules read every secret of the cluster, External Secrets' key among them:
    # the agent reads the pods and their logs in the namespaces it ships and its own, where it
    # finds the node exporter's pods, and nothing else
    rbac = {
      create     = true
      namespaces = concat(local.log_namespaces, [kubernetes_namespace_v1.alloy[0].metadata[0].name])
      rules = [{
        apiGroups = [""]
        resources = ["pods", "pods/log"]
        verbs     = ["get", "list", "watch"]
      }]
      clusterRules = []
    }
    alloy = {
      envFrom = [{ secretRef = { name = kubernetes_secret_v1.alloy[0].metadata[0].name } }]
      configMap = {
        content = templatefile("${path.module}/alloy.alloy", {
          cluster       = var.cluster_name
          namespaces    = local.log_namespaces
          own_namespace = kubernetes_namespace_v1.alloy[0].metadata[0].name
          probes        = var.probe_urls
          supabase_host = "${var.supabase_ref}.supabase.co"
        })
      }
    }
  })]
}

# Cockpit's agent and what it reads were one of each before Dev's cluster, which has none
moved {
  from = kubernetes_namespace_v1.alloy
  to   = kubernetes_namespace_v1.alloy[0]
}

moved {
  from = kubernetes_secret_v1.alloy
  to   = kubernetes_secret_v1.alloy[0]
}

moved {
  from = helm_release.kube_state_metrics
  to   = helm_release.kube_state_metrics[0]
}

moved {
  from = helm_release.node_exporter
  to   = helm_release.node_exporter[0]
}

moved {
  from = helm_release.alloy
  to   = helm_release.alloy[0]
}
