terraform {
  required_version = ">= 1.11"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "5.29.0"
    }
    scaleway = {
      source  = "scaleway/scaleway"
      version = "2.92.1"
    }
  }
}
