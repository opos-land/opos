# The records of the hosts of an environment whose zone Scaleway holds, Dev's
# (docs/adr/0034-address-dev-under-dev-opos-land-in-a-dns-zone-of-its-own.md): each straight at
# the public address of the server its cluster runs on, whose ingress controller answers Let's
# Encrypt's HTTP challenge on them. The mail's records are the mail unit's.

# The zone of the domain the project holds: read first, so that a record never lands in a zone the
# API would make elsewhere
data "scaleway_domain_zone" "this" {
  project_id = var.project_id
  domain     = var.zone
}

locals {
  records = merge(
    { for label in var.labels : "${label}/A" => { label = label, type = "A", data = var.ipv4 } },
    var.ipv6 == null ? {} : {
      for label in var.labels : "${label}/AAAA" => { label = label, type = "AAAA", data = var.ipv6 }
    },
  )
}

resource "scaleway_domain_record" "this" {
  for_each = local.records

  project_id = var.project_id
  dns_zone   = data.scaleway_domain_zone.this.id
  name       = each.value.label
  type       = each.value.type
  data       = each.value.data
  ttl        = 300
}
