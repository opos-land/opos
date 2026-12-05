# 0141. Act on a session only when its two cookies are one session

- Status: Accepted
- Date: 2026-12-04

## Context

The browser holds the session in two cookies, an access token and a refresh token
([0004](0004-make-the-api-the-only-backend-with-the-session-in-cookies.md)), and sends them
apart. The guard verifies the access token alone. The routes that act through Supabase Auth with
the session itself, those of two-factor authentication and the change of a password, gave both
tokens to Supabase Auth's client, which keeps any pair it is given. Near the end of the access
token the client refreshes by itself with the refresh token and goes on as whichever session that
token belongs to, while the API had judged the account, its rate limits and its recent sign-in
by the access token.

## Decision

- A route that acts through Supabase Auth with the request's session first loads both cookies
  into the client, refreshes a session within 150 seconds of its end, and then acts only when the
  session the client holds has the account and the session of the access token the guard
  verified. Anything else answers `401` `session.invalid` and clears the cookies.

## Alternatives

- **Check the session after the work.** The work would already have acted on the other session.
- **Refuse an access token near its end and let the browser refresh first.** The browser would
  meet a refusal for a session that is valid, on routes it calls rarely, and the check of the
  pair would still be missing for any other way the client refreshes.

## Consequences

- A request whose two cookies are of different sessions changes nothing and signs the browser out
  of the application.
- A session within 150 seconds of its end is refreshed on these routes, and its new cookies are
  written, a little earlier than the client would have done it.
