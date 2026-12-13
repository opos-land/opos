# 0169. Cut off old TOTP proof when MFA is removed

<!-- coderabbit-ai-generated:v1 -->

- Status: Proposed
- Date: 2026-12-13

## Context

The API verifies signed access tokens locally. Ending refresh sessions does not change an issued
access token, and its `aal2` could outlive the factor that granted it (ARCHITECTURE.md, Sessions
and sign-in). The same applies after an admin reset, which ends no refresh sessions.

## Decision

The factor mirror records a cutoff when the last verified factor goes away. Each guarded request
checks the signed TOTP proof time against that cutoff before establishing account authority.
Reenrollment keeps the cutoff. The cutoff second itself is refused because Supabase Auth records
proof in whole seconds.

## Alternatives

Checking only whether a refresh session exists does not cover the retained session or an admin
reset. Comparing access token issuance time does not check when the second factor was proved.

## Consequences

Earlier proof gets `session.invalid`, so the client can refresh and continue with the assurance
level Supabase Auth now reports. If a proof was made within the cutoff second, the account may
need to sign in and verify again. Rollout also excludes proofs in the enrollment second for
accounts already enrolled.
