# Google sign-in on our own domain

- Status: Implemented
- Domain owner: the team: sign-in is part of the core, not of a module
- Decisions: [0168](../adr/0168-run-google-sign-in-in-the-api-and-hand-supabase-auth-the-id-token.md)

## Goal

A visitor who signs in with Google sees only `opos.land` on the way: Google's account chooser
and consent screen name the API's host, never a Supabase project's. It serves step 7 of
[the MVP flow](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow), where a visitor makes an account,
and moves "our own domain during Google sign-in" into the MVP
([PRODUCT.md 11](../PRODUCT.md#11-mvp-scope-vs-beyond-mvp)). What a person sees in the portal and
the panel does not change: the same button, the same return to the page they started from, the
same messages on the login page.

## Business rules

- **G1. Our own host.** The only authorized redirect URI of each environment's Google client is
  the API's `/auth/google/callback`. No Supabase address reaches the browser during a sign-in.
- **G2. The start keeps its rules.** `GET /auth/google` names the application, the portal or the
  panel, or answers `400`; it spends the limit the public auth routes share, and over a limit
  returns to the application's login page with `auth.over_request_rate_limit`; a `redirect` that
  is not a path of the application becomes its start page.
- **G3. One flow, one browser.** The start draws a new PKCE verifier, a `state` and a `nonce` and
  keeps them, with the application and the path, in the `opos_google` cookie for 10 minutes:
  `HttpOnly`, `SameSite=Lax`, path `/`, a `__Host-` name over https. Google gets the S256
  challenge of the verifier, the state, and the SHA-256 of the nonce, which is what Supabase Auth
  compares the ID token's nonce with. None of the three appears in a body or a log, nor in a `Location`
  but Google's and, locally, the forward of G9, which carries Google's query with its state.
- **G4. The callback refuses before it asks anyone.** The cookie goes whatever happens. With no
  cookie, or one that does not parse, the callback returns to the portal's login page; with an
  expired flow, a `state` that is not the cookie's, an `error` from Google (the visitor cancelled
  or Google refused) or no `code`, it returns to the login page of the flow's application with
  `auth.google-failed` and the flow's path, and exchanges nothing.
- **G5. The exchange.** The API sends the code, the verifier, the redirect URI and the client
  secret to Google's token endpoint. A refusal, an answer without an ID token, or no answer in 10
  seconds returns to the login page with `auth.google-failed`; the log names Google's status and
  error code, never the code, the verifier or a token.
- **G6. Supabase Auth signs the person in.** The API hands the ID token, the access token Google
  issued with it and the nonce to Supabase Auth's `id_token` grant for the provider `google`. Its rate limit returns to the login page with
  `auth.over_request_rate_limit`, any other refusal or outage with `auth.google-failed`; the log
  names its code and status. Supabase Auth finds or makes the user as its own redirect did: a new
  account takes its first and last name from Google's name, and an account of the same confirmed
  email address is the one signed in.
- **G7. The session as before.** The session cookies of the flow's application, the record of
  where the browser signed in, the return to the flow's path judged again, and the code screen of
  two-factor authentication for an account with a verified factor and a session below `aal2`. A
  session whose user has no account row signs nobody in.
- **G8. A deployment has its client.** Dev and production refuse to start without the Google
  client's id and secret. Locally they are optional: without them, the start returns to the login
  page with `auth.google-failed` and logs why.
- **G9. A personal client locally.** Google takes a plain `http` redirect URI only on `localhost`,
  never on `api.opos.localhost`. Locally, and only there, `GOOGLE_REDIRECT_URI` may name the
  callback on an `http` address of the machine itself, `http://localhost:<port>`; a request that reaches the callback on that host is sent
  on, with its query, to the same path on the API's own address, where the `opos_google` cookie
  is. Everywhere else the redirect URI is the API's own callback.

## Shape

- **Routes.** `GET /auth/google` and `GET /auth/google/callback` keep their paths and stay plain
  Nest routes that answer `302`. The contract documents the callback's query as Google sends it: a
  `code` and a `state`, or an `error` and a `state`.
- **Google.** The API reads Google's authorization and token endpoints as constants, asks for the
  scopes `openid`, `email` and `profile`, and calls the token endpoint through `fetch` with a
  timeout. The ID token is handed on as it came, unread: Supabase Auth verifies its signature,
  issuer, audience, nonce and, with the access token, its `at_hash`.
- **Supabase Auth.** The `id_token` grant goes through the same client as every other call of the
  API, implicit and with no storage. The PKCE client that kept Supabase Auth's verifier goes.
  Supabase Auth keeps the Google provider enabled with the client id and secret, and its allow list
  of redirects loses the API's callback, locally and on a deployment.
- **Configuration.** The API's environment takes `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`,
  and locally `GOOGLE_REDIRECT_URI` (G9).
  On a deployment External Secrets reads them from the secrets `google-client-id` and
  `google-client-secret`, which Supabase Auth's settings already read. Locally `pnpm stack:init`
  gives `apps/api/.env` the personal client `supabase/.env` holds, and the other way round.
- **The Google client.** Set up by hand, as before ([infra/SUPABASE.md](../../infra/SUPABASE.md),
  Google): Dev's client takes `https://api.dev.opos.land/auth/google/callback`, production's
  `https://api.opos.land/auth/google/callback`, each before the release that carries this, and
  drops the Supabase callback after it.

## Tenant isolation and permissions

No table, no tenant data and no permission change. Both routes stay public and outside the
portal's origin rule, as navigations that carry no `Origin`. The session Supabase Auth issues is
verified by the same guard as every other.

## Tests

API integration tests against the real API, with Google's token endpoint and Supabase Auth's
`id_token` grant stubbed at `fetch` as the current tests stub Supabase Auth: the token endpoint
issues an ID token only for a code whose verifier hashes to the challenge of the redirect, and the
grant accepts it only when the SHA-256 of the nonce it gets is the token's nonce.

- The start redirects to Google's authorization endpoint with the client id, the API's callback,
  the scopes, `response_type=code`, the S256 challenge of the stored verifier, the stored state
  and the hash of the stored nonce; it keeps every case it has today (the cookie's attributes, a
  new verifier each time, the judged path, the refused application, the limits).
- Without a Google client, the start returns to the application's login page with
  `auth.google-failed` and sets no cookie.
- With `GOOGLE_REDIRECT_URI`, the start names it to Google and the token endpoint gets it; the
  callback on its host sends the query on to the API's address, and on the API's address signs in.
  The variable is refused beyond local.
- The callback signs in through both stubs, sets the session cookies, records the sign-in and
  returns to the stored path; `GET /me` names the Google method; the 2FA cases stay.
- It refuses, with no exchange, a missing or foreign cookie, an expired flow, a missing or wrong
  `state`, an `error` from Google and a missing `code`, each to the right login page.
- A refused exchange at Google, an answer with no ID token and a timeout each return with
  `auth.google-failed`; a nonce that does not match is refused by the grant stub and returns the
  same.
- The grant's `over_request_rate_limit` returns with `auth.over_request_rate_limit`, any other
  code with `auth.google-failed`.
- The logs of a failure name the status and the code, never the code of the query, the verifier,
  the nonce, the state or a token.

Unit tests of the pure parts: the cookie's value and its parsing, the authorization address, the
nonce's hash and the mapping of a refusal to a login code. `scripts/stack-init.test.mjs` covers the
copy of the personal client, and `scripts/supabase-auth.test.mjs` keeps the two Supabase settings
equal. No e2e scenario reaches Google: the smoke test after the release that carries this signs
in with Google on Dev and production by hand.

## Out of scope

- Brand verification of the Google app, with its name and logo on the consent screen: once the
  designer's logo exists ([PRODUCT.md 8](../PRODUCT.md#8-design-and-public-image)).
- Other sign-in providers, and Google's sign-in button or One Tap in the page
  ([PRODUCT.md 11](../PRODUCT.md#11-mvp-scope-vs-beyond-mvp)).
- A custom domain of Supabase, which nothing needs once the browser never meets Supabase.
