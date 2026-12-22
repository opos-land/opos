# The zone held records before this unit, made by hand: each one at a name this unit writes is
# taken into its state on the first apply, then changed to what the unit says, rather than doubled
# beside it. The lookup runs on every plan; a record the state already holds is imported no more.
# Records at other names stay as they are. The zone's MX records are read too, for mail.tf to
# find any that are not Email Routing's.

# One read for each type this unit looks at: the provider gives a CAA record's flags as a number and
# every other record's as null, and OpenTofu cannot decode a list that holds both (provider 5.29.0)
data "cloudflare_dns_records" "zone" {
  for_each = toset(["A", "AAAA", "CNAME", "TXT", "CAA", "NS", "MX"])

  zone_id   = var.zone_id
  type      = each.key
  max_items = 5000
}

locals {
  existing = flatten([for type, records in data.cloudflare_dns_records.zone : records.result])

  # The address of each record this unit writes, with the records already there that it replaces.
  # A host's A record replaces an A or a CNAME at its name: the zone answers with one of them.
  candidates = merge(
    {
      for host in local.hosts : "host:${host}" => [
        for r in local.existing : r.id if r.name == host && contains(["A", "CNAME"], r.type)
      ]
    },
    {
      "spf" = [
        for r in local.existing : r.id
        if r.name == var.zone && r.type == "TXT" && can(regex("^\"?v=spf1 ", r.content))
      ]
      "caa" = [
        for r in local.existing : r.id
        if r.name == var.zone && r.type == "CAA" && try(r.data.tag, "") == "issue"
      ]
      "dkim" = [
        for r in local.existing : r.id
        if r.name == local.dkim_name && r.type == "TXT"
      ]
      "dmarc" = [
        for r in local.existing : r.id
        if r.name == local.dmarc_name && r.type == "TXT"
      ]
    },
    {
      for ns in var.delegation_name_servers : "delegation:${ns}" => [
        for r in local.existing : r.id
        if r.name == "${var.delegated_label}.${var.zone}" && r.type == "NS" && trimsuffix(r.content, ".") == ns
      ]
    },
  )

  # One record to adopt for each address; more than one stops the plan at the resource's
  # precondition, since the unit cannot know which to keep
  adopt = { for address, ids in local.candidates : address => ids[0] if length(ids) == 1 }

  # An AAAA record at a host would send IPv6 visitors elsewhere than the load balancer, which has
  # no IPv6; a record Cloudflare's proxy answered with, for a proxied A record, is no record
  stray_aaaa = sort([for r in local.existing : r.name if r.type == "AAAA" && contains(local.hosts, r.name)])
}

import {
  for_each = { for host in local.hosts : host => local.adopt["host:${host}"] if contains(keys(local.adopt), "host:${host}") }
  to       = cloudflare_dns_record.host[each.key]
  id       = "${var.zone_id}/${each.value}"
}

import {
  for_each = { for address in ["spf"] : address => local.adopt[address] if contains(keys(local.adopt), address) }
  to       = cloudflare_dns_record.spf
  id       = "${var.zone_id}/${each.value}"
}

import {
  for_each = { for address in ["caa"] : address => local.adopt[address] if contains(keys(local.adopt), address) }
  to       = cloudflare_dns_record.caa
  id       = "${var.zone_id}/${each.value}"
}

import {
  for_each = { for address in ["dkim"] : address => local.adopt[address] if contains(keys(local.adopt), address) }
  to       = cloudflare_dns_record.dkim
  id       = "${var.zone_id}/${each.value}"
}

import {
  for_each = { for address in ["dmarc"] : address => local.adopt[address] if contains(keys(local.adopt), address) }
  to       = cloudflare_dns_record.dmarc
  id       = "${var.zone_id}/${each.value}"
}

import {
  for_each = { for ns in var.delegation_name_servers : ns => local.adopt["delegation:${ns}"] if contains(keys(local.adopt), "delegation:${ns}") }
  to       = cloudflare_dns_record.delegation[each.key]
  id       = "${var.zone_id}/${each.value}"
}
