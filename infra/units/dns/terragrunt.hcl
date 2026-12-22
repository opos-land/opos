# The records of a zone at Cloudflare and its inbound mail. Values: zone, zone_id, host_labels,
# spf_includes, delegated_label, delegation_name_servers, forward_to_secret. From other units' outputs, ingress_ip_address and the
# tem_* records, come from the stack.

include "root" {
  path = find_in_parent_folders("root.hcl")
}

include "cloudflare" {
  path = find_in_parent_folders("cloudflare.hcl")
}

terraform {
  source = "${get_repo_root()}/infra/modules/dns"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  zone                    = values.zone
  zone_id                 = values.zone_id
  host_labels             = values.host_labels
  spf_includes            = values.spf_includes
  delegated_label         = values.delegated_label
  delegation_name_servers = values.delegation_name_servers
  forward_to_secret       = values.forward_to_secret
}
