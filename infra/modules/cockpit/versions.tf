terraform {
  required_version = ">= 1.11"

  required_providers {
    grafana = {
      source  = "grafana/grafana"
      version = "5.1.0"
    }
    scaleway = {
      source  = "scaleway/scaleway"
      version = "2.94.1"
    }
  }
}
