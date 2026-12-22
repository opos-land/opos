# The zone's inbound mail: Cloudflare's Email Routing receives the mail of every address of the
# zone, and its catch-all hands each message to the Worker of forward.mjs, which forwards it to every
# destination entered into a secret, the operators'
# (docs/adr/0198-route-every-address-of-opos-land-to-the-operators-through-an-email-worker.md).
# Email Routing writes and locks its own records, its MX and its DKIM key, so this unit names none
# of them; the zone's one SPF record, in main.tf, names Email Routing among its senders.

# The destinations, split by commas or lines: a person's address is entered there and never enters
# the repository. Read from the project's Secret Manager, as the token is.
data "scaleway_secret_version" "forward_to" {
  project_id  = var.project_id
  secret_name = var.forward_to_secret
  revision    = "latest_enabled"
}

# The zone's account, which holds the destinations and the Worker
data "cloudflare_zone" "this" {
  zone_id = var.zone_id
}

locals {
  account_id = data.cloudflare_zone.this.account.id

  # An address is no credential: the plan shows where the zone's mail goes. Cloudflare keeps a
  # destination in lower case.
  forward_to = sort(distinct([
    for address in split(",", replace(nonsensitive(base64decode(data.scaleway_secret_version.forward_to.data)), "\n", ",")) :
    lower(trimspace(address)) if trimspace(address) != ""
  ]))

  # The zone's MX records that are not Email Routing's: Email Routing refuses to start beside them
  mx_elsewhere = sort([
    for r in local.existing : r.content
    if r.type == "MX" && r.name == var.zone && !endswith(trimsuffix(r.content, "."), ".mx.cloudflare.net")
  ])
}

# Each destination receives a mail from Cloudflare whose link its holder follows once: until then
# the Worker's forwarding to it fails, and the sender's server tries again later
resource "cloudflare_email_routing_address" "forward_to" {
  for_each = toset(local.forward_to)

  account_id = local.account_id
  email      = each.value
}

resource "cloudflare_workers_script" "forward" {
  account_id         = local.account_id
  script_name        = "forward-mail"
  main_module        = "forward.mjs"
  content            = file("${path.module}/forward.mjs")
  compatibility_date = "2026-12-01"

  bindings = [{
    name = "FORWARD_TO"
    type = "secret_text"
    text = join(",", local.forward_to)
  }]

  # A failed forwarding leaves its line in the Worker's logs, which the dashboard shows
  observability = {
    enabled = true
    logs = {
      enabled         = true
      invocation_logs = true
    }
  }

  lifecycle {
    precondition {
      condition     = length(local.forward_to) > 0
      error_message = "The secret ${var.forward_to_secret} names no address; enter the operators' with mise run deploy:secret:set production ${var.forward_to_secret}."
    }
    # A destination in the zone would hand the mail back to the catch-all
    precondition {
      condition = alltrue([
        for address in local.forward_to :
        can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", address)) && !endswith(address, "@${var.zone}") && !endswith(address, ".${var.zone}")
      ])
      error_message = "Every address of ${var.forward_to_secret} is a mailbox outside ${var.zone}, such as an operator's own."
    }
  }

  depends_on = [cloudflare_email_routing_address.forward_to]
}

# Turning Email Routing off would delete its records with it and leave the zone's mail unanswered
resource "cloudflare_email_routing_settings" "this" {
  zone_id = var.zone_id

  lifecycle {
    prevent_destroy = true

    precondition {
      condition     = length(local.mx_elsewhere) == 0
      error_message = "The zone holds MX records of another provider (${join(", ", local.mx_elsewhere)}), beside which Email Routing does not start; delete them in Cloudflare."
    }
  }

  # Email Routing finds its sender in the zone's one SPF record when it starts
  depends_on = [cloudflare_dns_record.spf]
}

# The zone's catch-all always exists, so OpenTofu changes it and never deletes it: removing this
# resource leaves it as it was last written
resource "cloudflare_email_routing_catch_all" "this" {
  zone_id = var.zone_id
  name    = "Every address, to the operators"
  enabled = true

  matchers = [{ type = "all" }]
  actions = [{
    type  = "worker"
    value = [cloudflare_workers_script.forward.script_name]
  }]

  depends_on = [cloudflare_email_routing_settings.this]
}
