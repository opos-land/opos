# 0169. Limit External Secrets to workload values

<!-- coderabbit-ai-generated:v1 -->

- Status: Accepted
- Date: 2026-12-13

## Context

[0121](0121-keep-every-secret-in-scaleway-secret-manager-and-read-productions-into-its-cluster-through-external-secrets.md)
put the cluster's values and the operators' values in the same project's Secret Manager.
[0151](0151-confine-what-argo-cd-applies-to-a-project-of-each-application.md) confined a release to
its namespace and kinds. The store checks that namespace, which does not separate the two sets of values.

## Decision

The administrator's OpenTofu apply limits the External Secrets identity's access to the values
named for workloads in each environment. The names are exact root paths. A separate permission
lets the provider list secret metadata and resolve revisions. The Scaleway rule applies to the
parent secret for every version, regardless of how a release refers to it. The store still admits
only OPOS's namespace. This narrows the access granted by 0121; its other rules stand.

## Alternatives

- A project of its own for workload values would also isolate their metadata. It would require
  a project, new grants and a migration of the existing values.
- Checking references at admission would narrow what a manifest can request while leaving the
  provider key able to read all values. The IAM rule keeps the boundary at the read itself.

## Consequences

- A new workload value needs an administrator's apply before the release reads it. Test that each
  environment's allowlist matches the values its release needs.
- A policy change does not remove Kubernetes Secrets already materialized. Operators should check
  the namespace for unexpected copies and revoke or rotate any credential found exposed.

## Sources

- [Scaleway IAM resource conditions](https://www.scaleway.com/en/docs/iam/policies-permissions/understanding-resource-level-conditions/)
- [Scaleway services that support resource conditions](https://www.scaleway.com/en/docs/iam/policies-permissions/supported-products-resource-level/)
