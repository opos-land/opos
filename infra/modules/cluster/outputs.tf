output "cluster_id" {
  description = "The cluster's id, with its region, which the add-ons' and the configuration's units reach it by"
  value       = scaleway_k8s_cluster.this.id
}

output "ingress_ip_id" {
  description = "The id of the load balancer's IP, without its zone, which the ingress controller's Service names"
  value       = element(split("/", scaleway_lb_ip.ingress.id), 1)
}

output "ingress_ip_address" {
  description = "The load balancer's IPv4, which the records of the hosts point at"
  value       = scaleway_lb_ip.ingress.ip_address
}

output "zone" {
  description = "The zone of the load balancer"
  value       = var.zone
}

output "private_network_subnet" {
  description = "The subnet the load balancer and the nodes reach the ingress controller from"
  value       = var.private_network_subnet
}

output "apiserver_url" {
  description = "The address of the cluster's API server, which the units that change the cluster reach"
  value       = scaleway_k8s_cluster.this.apiserver_url
}

output "cluster_ca_certificate" {
  description = "The CA of the cluster's API server, in base64; a public certificate, apart from the kubeconfig's token"
  value       = nonsensitive(scaleway_k8s_cluster.this.kubeconfig[0].cluster_ca_certificate)
}
