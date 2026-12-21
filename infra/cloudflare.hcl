# For the units that write the records of a zone at Cloudflare and its inbound mail, beside root.hcl
# (docs/adr/0122-write-the-records-of-opos-land-at-cloudflare-from-productions-opentofu.md,
# docs/adr/0198-route-every-address-of-opos-land-to-the-operators-through-an-email-worker.md). The
# token may edit the zone's DNS and Email Routing, and the destinations and Workers of its account,
# and nothing else; it is read from Secret Manager for the length of a run and never reaches the
# state. It reaches the whole zone and its account, so only production's project holds it.

locals {
  env = yamldecode(file(find_in_parent_folders("env.yaml")))
}

generate "cloudflare" {
  path      = "cloudflare.tf"
  if_exists = "overwrite_terragrunt"
  contents  = <<-EOF
    ephemeral "scaleway_secret_version" "cloudflare_token" {
      project_id  = ${try(jsonencode(coalesce(local.env.scaleway.project_id)), "null")}
      region      = "${local.env.scaleway.region}"
      secret_name = "${local.env.cloudflare.token_secret}"
      revision    = "latest_enabled"
    }

    provider "cloudflare" {
      # Secret Manager hands out the value in base64
      api_token = base64decode(ephemeral.scaleway_secret_version.cloudflare_token.data)
    }
  EOF
}
