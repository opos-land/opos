# 0169. Check that a session still exists on protected requests

- Status: Proposed
- Date: 2026-12-13

## Context

Portal and panel share the cookies on the API host. An outstanding refresh can deliver
new cookies after sign-out. The access token in that response keeps a valid signature
until its expiry even after Supabase Auth removes the session.

## Decision

After verifying an access token locally, the API checks the current session with
Supabase Auth before granting account authority. A sign-out succeeds when the session
ends or is already gone. See [Sessions and sign-in](../ARCHITECTURE.md#sessions-and-sign-in).

## Alternatives

- Coordinate tabs in the browser. Portal and panel run on different origins, and the
  API must enforce revocation regardless of when a browser receives a response.
- Store another record of revocation. Supabase Auth already records whether its
  session exists; a separate record would need to agree with it.

## Consequences

An access token for an ended session cannot authorize a protected request, even if the
browser still holds it. Protected requests depend on a live Auth call. If that call
or sign-out cannot reach Auth, the API reports a retryable error and leaves the cookies
in place. Public requests do not make the session call.

<!-- coderabbit-ai-generated:v1 -->
