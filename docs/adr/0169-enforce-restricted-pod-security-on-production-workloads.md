# 0169. Enforce Restricted Pod Security on production workloads

- Status: Proposed
- Date: 2026-12-13

## Context

The application project bounds what a release can apply by kind and namespace. The workload
namespace also needs a boundary on the access its pods can request from the node.

## Decision

The operator applies Kubernetes Restricted Pod Security to OPOS's production namespace through
the unit that owns it. The policy version is pinned to the production Kubernetes minor version and
reviewed when that version changes. The release project cannot change the namespace. The policy
needs no exemptions for the production workloads or the certificate solver.

## Alternatives

Manifest checks in CI catch regressions before a release, but only admission can enforce the
boundary on every pod the cluster is asked to run.

## Consequences

Before applying the unit, check that the currently released templates and the pods already in the
namespace meet the policy. Admission does not evict existing pods when the namespace is labeled;
new pods, including replacements, must meet the policy. Dev's shared cluster keeps its own policy.

<!-- coderabbit-ai-generated:v1 -->
