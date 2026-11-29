# The environment's namespace of Scaleway's Container Registry, which production's release job
# pushes every image of a release to and the cluster pulls them from
# (docs/adr/0117-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md).
# Private: a pull needs a key of the project. The key that pushes is the shared unit's.
resource "scaleway_registry_namespace" "this" {
  name        = var.name
  description = "The images of the releases of ${var.name}"
  is_public   = false
  project_id  = var.project_id
  region      = var.region
}
