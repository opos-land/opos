variable "project_id" {
  description = "The Scaleway project of the environment, the provider's own"
  type        = string
}

variable "region" {
  description = "The region of Transactional Email"
  type        = string
}

variable "zone" {
  description = "The zone at Cloudflare, production's domain"
  type        = string
}

variable "zone_id" {
  description = "The zone's id at Cloudflare, on its overview page"
  type        = string

  validation {
    condition     = can(regex("^[0-9a-f]{32}$", var.zone_id))
    error_message = "A Cloudflare zone's id is 32 hexadecimal characters."
  }
}

variable "host_labels" {
  description = "The hosts under the zone the load balancer answers, the zone itself always among them"
  type        = list(string)
}

variable "ingress_ip_address" {
  description = "The load balancer's IPv4"
  type        = string
}

variable "spf_includes" {
  description = "The senders the zone's SPF names beside Transactional Email, Email Routing's among them"
  type        = list(string)
}

variable "tem_domain_id" {
  description = "Transactional Email's domain, which the records let send"
  type        = string
}

variable "tem_spf_config" {
  description = "Transactional Email's part of the SPF record"
  type        = string
}

variable "tem_dkim_name" {
  description = "The name of Transactional Email's DKIM record, under the zone"
  type        = string
}

variable "tem_dkim_config" {
  description = "Transactional Email's DKIM key"
  type        = string
}

variable "tem_dmarc_name" {
  description = "The name of the DMARC record, under the zone"
  type        = string
}

variable "tem_dmarc_config" {
  description = "The DMARC policy"
  type        = string
}

variable "delegated_label" {
  description = "The label of the zone delegated to Scaleway, Dev's"
  type        = string
}

variable "delegation_name_servers" {
  description = "The name servers of the delegated zone"
  type        = list(string)
}

variable "forward_to_secret" {
  description = "The entered secret holding the addresses the zone's mail is forwarded to, split by commas or lines"
  type        = string
}
