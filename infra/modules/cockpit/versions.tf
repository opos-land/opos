terraform {
  required_version = ">= 1.11"

  required_providers {
    grafana = {
      source  = "grafana/grafana"
      version = "4.55.0"
    }
    scaleway = {
      source  = "scaleway/scaleway"
      version = "2.93.0"
    }
  }
}
