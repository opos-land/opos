# What an environment needs from its Scaleway organisation rather than from its project, applied by
# an administrator of the organisation: an operator's key has no rights here. The operators' group
# and what it may do in the project, the key the API sends mail with, and the key the API opens the
# bucket of uploaded files with, in the project the bootstrap made for it.

# Who is in the group stays out of the repository: an administrator adds people with
# mise run deploy:access:grant, and OpenTofu leaves the members alone.
resource "scaleway_iam_group" "operators" {
  name                = "${var.project}-operators"
  description         = "Run the deploy commands of the ${var.project} project"
  external_membership = true
}

# What the deploy commands need in the environment's project and nothing more: never an
# administrator of the organisation
resource "scaleway_iam_policy" "operators" {
  name        = "${var.project}-operators"
  description = "What the deploy commands of the ${var.project} project need"
  group_id    = scaleway_iam_group.operators.id

  rule {
    project_ids = [var.project_id]
    permission_set_names = concat([
      "SecretManagerFullAccess",
      "DomainsDNSFullAccess",
      "ObjectStorageFullAccess",
      "TransactionalEmailFullAccess",
    ], var.operator_permission_sets)
  }

  # The files unit keeps the bucket's settings; the operators restore a removed file. The backups
  # unit keeps the backups bucket, and the operators fetch a dump for a restore drill.
  rule {
    project_ids          = sort(compact([var.files_project_id, var.backups_project_id]))
    permission_set_names = ["ObjectStorageFullAccess"]
  }
}

# The API signs in to the SMTP relay with the key of an application that may only send mail in the
# project. Its secret goes straight into Secret Manager and never into the state; raising
# smtp_key_version in env.yaml replaces it.
resource "scaleway_iam_application" "smtp" {
  name        = "${var.project}-smtp"
  description = "Sends the transactional mail of the ${var.project} project"
}

resource "scaleway_iam_policy" "smtp" {
  name           = "${var.project}-smtp"
  description    = "Send mail through Transactional Email in the ${var.project} project"
  application_id = scaleway_iam_application.smtp.id

  rule {
    project_ids          = [var.project_id]
    permission_set_names = ["TransactionalEmailEmailSmtpCreate"]
  }
}

resource "scaleway_secret" "smtp" {
  project_id = var.project_id
  region     = var.region
  name       = var.smtp_secret
  path       = "/"
  tags       = ["source:shared"]
}

resource "terraform_data" "smtp_key_version" {
  input = var.smtp_key_version
}

resource "scaleway_iam_api_key" "smtp" {
  application_id     = scaleway_iam_application.smtp.id
  default_project_id = var.project_id
  description        = "The SMTP password of the ${var.project} project's API"
  secret_id          = scaleway_secret.smtp.id

  lifecycle {
    # Scaleway gives a key the year the organisation caps its life at, which no configuration
    # here names (infra/README.md, Secrets)
    ignore_changes       = [expires_at]
    replace_triggered_by = [terraform_data.smtp_key_version]
  }
}

# Object Storage rights reach every bucket of the project they are granted in, and a bucket policy
# names users and applications, never a group. So the bucket of uploaded files lies in a project
# that holds it alone, and the API's key, granted there alone, opens that bucket and nothing else:
# never the state's bucket (docs/adr/0069-keep-an-environments-uploaded-files-in-a-scaleway-project-of-their-own.md).
resource "scaleway_iam_application" "files" {
  name        = "${var.project}-files"
  description = "Keeps, reads and removes the uploaded files of the ${var.project} project's API"
}

# Objects alone: the API never changes the bucket's settings, its versions or its policy
resource "scaleway_iam_policy" "files" {
  name           = "${var.project}-files"
  description    = "Read, write and delete the objects of the bucket of uploaded files of the ${var.project} project"
  application_id = scaleway_iam_application.files.id

  rule {
    project_ids = [var.files_project_id]
    permission_set_names = [
      "ObjectStorageObjectsRead",
      "ObjectStorageObjectsWrite",
      "ObjectStorageObjectsDelete",
    ]
  }
}

# The secret key goes straight into the environment's Secret Manager and never into the state;
# raising files_key_version in env.yaml replaces it. Its default project is the bucket's, which
# Scaleway's S3 API scopes a key's requests to.
resource "scaleway_secret" "files" {
  project_id = var.project_id
  region     = var.region
  name       = var.files_key_secret
  path       = "/"
  tags       = ["source:shared"]
}

resource "terraform_data" "files_key_version" {
  input = var.files_key_version
}

resource "scaleway_iam_api_key" "files" {
  application_id     = scaleway_iam_application.files.id
  default_project_id = var.files_project_id
  description        = "The key of the bucket of uploaded files of the ${var.project} project's API"
  secret_id          = scaleway_secret.files.id

  lifecycle {
    # Scaleway gives a key the year the organisation caps its life at, which no configuration
    # here names (infra/README.md, Secrets)
    ignore_changes       = [expires_at]
    replace_triggered_by = [terraform_data.files_key_version]
  }
}

# The keys of a running service beyond the API's two, each the key of an application of its own,
# with the rights it names in one project, its secret key written straight into Secret Manager and
# never into the state; raising its version replaces it. Production's: the release job's push to
# the registry, the cluster's pull from it, External Secrets' read of the secrets, the backup's
# write and Dev's read of the backups bucket, and the backup's read of the bucket of uploaded files
# (docs/specs/0020-production-deployment.md).
resource "scaleway_iam_application" "service" {
  for_each = var.service_keys

  name        = "${var.project}-${each.key}"
  description = each.value.description
}

resource "scaleway_iam_policy" "service" {
  for_each = var.service_keys

  name           = "${var.project}-${each.key}"
  description    = each.value.description
  application_id = scaleway_iam_application.service[each.key].id

  rule {
    project_ids          = [coalesce(each.value.project_id, var.project_id)]
    permission_set_names = each.value.permission_sets
  }

  # The Scaleway provider in External Secrets lists secrets and resolves revisions by metadata.
  # Grant payload access separately, against exact root paths. A missing list grants no access.
  # By name, not by id as Scaleway advises: renaming a secret takes the operators' full access,
  # which reads every value anyway, and ids would need the secrets before this unit, which an
  # administrator applies first.
  dynamic "rule" {
    for_each = length(each.value.secret_value_names) == 0 ? [] : [each.value.secret_value_names]

    content {
      project_ids          = [coalesce(each.value.project_id, var.project_id)]
      permission_set_names = ["SecretManagerSecretAccess"]
      condition            = "resource.name in ${jsonencode([for name in sort(tolist(rule.value)) : "/${name}"])}"
    }
  }
}

resource "scaleway_secret" "service" {
  for_each = var.service_keys

  project_id = var.project_id
  region     = var.region
  name       = each.value.secret
  path       = "/"
  tags       = ["source:shared"]
}

resource "terraform_data" "service_key_version" {
  for_each = var.service_keys

  input = each.value.version
}

resource "scaleway_iam_api_key" "service" {
  for_each = var.service_keys

  application_id     = scaleway_iam_application.service[each.key].id
  default_project_id = coalesce(each.value.project_id, var.project_id)
  description        = each.value.description
  secret_id          = scaleway_secret.service[each.key].id

  lifecycle {
    # Scaleway gives a key the year the organisation caps its life at, which no configuration
    # here names (infra/README.md, Secrets)
    ignore_changes       = [expires_at]
    replace_triggered_by = [terraform_data.service_key_version[each.key]]
  }
}
