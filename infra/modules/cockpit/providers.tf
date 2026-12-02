# Cockpit's Grafana signs a request in with a Scaleway key in X-Auth-Token, the operator's own here,
# which the deploy commands read from the operator's profile: no token of Grafana lies in this
# unit's state.
provider "grafana" {
  url  = data.scaleway_cockpit_grafana.this.grafana_url
  auth = "anonymous"

  http_headers = {
    "X-Auth-Token" = var.operator_secret_key
  }
}
