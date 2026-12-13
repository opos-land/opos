# What OPOS writes into a cluster it shares with other tenants: its workloads' namespace and External
# Secrets' key. Values: eso_key_secret, workloads_namespace, external_secrets_namespace,
# argo_cd_namespace. From other units' outputs, External Secrets' access key comes from the stack.

include "root" {
  path = find_in_parent_folders("root.hcl")
}

include "cluster" {
  path = find_in_parent_folders("cluster.hcl")
}

terraform {
  source = "${get_repo_root()}/infra/modules/cluster-tenant"
  # The module's committed lock file stands; a generated unit keeps no copy
  copy_terraform_lock_file = false
}

inputs = {
  eso_key_secret             = values.eso_key_secret
  workloads_namespace        = values.workloads_namespace
  external_secrets_namespace = values.external_secrets_namespace
  argo_cd_namespace          = values.argo_cd_namespace
}
