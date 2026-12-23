# The records of production's zone at Cloudflare
# (docs/adr/0122-write-the-records-of-opos-land-at-cloudflare-from-productions-opentofu.md): the
# hosts, pointing at the load balancer; the records Transactional Email needs to send from the
# zone; a CAA record that admits Let's Encrypt alone; and the delegation of Dev's zone. DNS only:
# Cloudflare proxies nothing. The zone's inbound mail is Email Routing's (mail.tf). Records this
# unit does not name stay as they are, and those it writes that the zone already held it adopts
# (adopt.tf).

locals {
  hosts = toset(concat([var.zone], [for label in var.host_labels : "${label}.${var.zone}"]))

  # A TXT record's value as Cloudflare keeps it: quoted strings of at most 255 characters, joined
  # by a space, so that a long one, such as the DKIM key, plans no change once written
  txt = {
    for key, value in {
      spf   = local.spf
      dkim  = var.tem_dkim_config
      dmarc = var.tem_dmarc_config
    } : key => join(" ", [for i in range(0, length(value), 255) : "\"${substr(value, i, 255)}\""])
  }

  # Transactional Email names its records in full, with the root's dot; a name within the zone
  # is completed with it
  dkim_name  = endswith(trimsuffix(var.tem_dkim_name, "."), ".${var.zone}") ? trimsuffix(var.tem_dkim_name, ".") : "${var.tem_dkim_name}.${var.zone}"
  dmarc_name = endswith(trimsuffix(var.tem_dmarc_name, "."), ".${var.zone}") ? trimsuffix(var.tem_dmarc_name, ".") : "${var.tem_dmarc_name}.${var.zone}"

  # One SPF record holds every sender of the zone: Email Routing, which forwards its mail, and
  # Transactional Email
  spf = join(" ", concat(
    ["v=spf1"],
    [for include in var.spf_includes : "include:${include}"],
    [var.tem_spf_config, "-all"],
  ))
}

resource "cloudflare_dns_record" "host" {
  for_each = local.hosts

  zone_id = var.zone_id
  name    = each.value
  type    = "A"
  content = var.ingress_ip_address
  proxied = false
  ttl     = 300
  comment = "Production's load balancer, written by OpenTofu"

  lifecycle {
    precondition {
      condition     = length(local.candidates["host:${each.value}"]) <= 1
      error_message = "The zone holds more than one A or CNAME record at ${each.value}; delete all but one in Cloudflare, which this unit then adopts (adopt.tf)."
    }
    precondition {
      condition     = !contains(local.stray_aaaa, each.value)
      error_message = "The zone holds an AAAA record at ${each.value}, which would send IPv6 visitors past the load balancer; delete it in Cloudflare."
    }
  }
}

resource "cloudflare_dns_record" "caa" {
  zone_id = var.zone_id
  name    = var.zone
  type    = "CAA"
  ttl     = 3600
  comment = "Only Let's Encrypt issues the zone's certificates, written by OpenTofu"

  lifecycle {
    precondition {
      condition     = length(local.candidates["caa"]) <= 1
      error_message = "The zone holds more than one CAA issue record at the zone; delete all but one in Cloudflare, which this unit then adopts (adopt.tf)."
    }
  }

  data = {
    flags = 0
    tag   = "issue"
    value = "letsencrypt.org"
  }
}

resource "cloudflare_dns_record" "spf" {
  zone_id = var.zone_id
  name    = var.zone
  type    = "TXT"
  content = local.txt.spf
  ttl     = 3600
  comment = "Every sender of the zone, Transactional Email among them, written by OpenTofu"

  lifecycle {
    precondition {
      condition     = length(local.candidates["spf"]) <= 1
      error_message = "The zone holds more than one SPF record; delete all but one in Cloudflare, which this unit then adopts (adopt.tf)."
    }
  }
}

resource "cloudflare_dns_record" "dkim" {
  zone_id = var.zone_id
  name    = local.dkim_name
  type    = "TXT"
  content = local.txt.dkim
  ttl     = 3600
  comment = "Transactional Email's key, written by OpenTofu"

  lifecycle {
    precondition {
      condition     = length(local.candidates["dkim"]) <= 1
      error_message = "The zone holds more than one TXT record at the DKIM name; delete all but one in Cloudflare, which this unit then adopts (adopt.tf)."
    }
  }
}

resource "cloudflare_dns_record" "dmarc" {
  zone_id = var.zone_id
  name    = local.dmarc_name
  type    = "TXT"
  content = local.txt.dmarc
  ttl     = 3600
  comment = "What receivers do with mail that fails SPF and DKIM, written by OpenTofu"

  lifecycle {
    precondition {
      condition     = length(local.candidates["dmarc"]) <= 1
      error_message = "The zone holds more than one TXT record at the DMARC name; delete all but one in Cloudflare, which this unit then adopts (adopt.tf)."
    }
  }
}

# Dev's zone is Scaleway's, in Dev's project (docs/adr/0122-write-the-records-of-opos-land-at-cloudflare-from-productions-opentofu.md)
resource "cloudflare_dns_record" "delegation" {
  for_each = toset(var.delegation_name_servers)

  zone_id = var.zone_id
  name    = "${var.delegated_label}.${var.zone}"
  type    = "NS"
  content = each.value
  ttl     = 86400
  comment = "Dev's zone at Scaleway, written by OpenTofu"

  lifecycle {
    precondition {
      condition     = length(local.candidates["delegation:${each.value}"]) <= 1
      error_message = "The zone holds the NS record ${each.value} of Dev's zone more than once; delete all but one in Cloudflare."
    }
  }
}

# Waits until Scaleway has seen the mail records; mail is refused before
resource "scaleway_tem_domain_validation" "this" {
  region    = var.region
  domain_id = var.tem_domain_id
  timeout   = 3600

  depends_on = [cloudflare_dns_record.spf, cloudflare_dns_record.dkim, cloudflare_dns_record.dmarc]
}
