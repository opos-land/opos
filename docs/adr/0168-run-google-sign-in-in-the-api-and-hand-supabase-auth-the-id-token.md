# 0168. Run Google sign-in in the API and hand Supabase Auth the ID token

- Status: Accepted
- Date: 2026-12-13

## Context

[0004](0004-make-the-api-the-only-backend-with-the-session-in-cookies.md) made the API the only
backend but left one Supabase address in the browser: Google sign-in went through Supabase Auth's
own OAuth redirect, so the authorized redirect URI of each environment's Google client was the
project's callback, `https://<ref>.supabase.co/auth/v1/callback`. While a Google app's branding is
not verified, Google's account chooser names the domain of that redirect URI, and a visitor who
signs in with Google read that they continue to a string of random characters under
`supabase.co`. That reads as a phishing page, at the step where a visitor makes an account to sign
up for an edition ([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow), step 7).

Two ways keep Supabase Auth's redirect and change what Google shows:

- Brand verification makes Google name the app instead of the domain. It needs a logo, which the
  platform does not have until the designer delivers one
  ([0106](0106-keep-generative-models-out-of-the-public-image-not-out-of-the-design-work.md)), and
  every authorized domain of the app verified as the team's own, which `supabase.co` cannot be.
- A custom domain of Supabase puts Auth on a host of `opos.land`. It is a paid add-on that only a
  paid plan offers, and every project stays on the Free plan until production needs Pro
  ([0113](0113-run-every-supabase-project-on-the-free-plan-until-production-needs-pro.md)).

Supabase Auth also signs a person in with an ID token a provider issued, the `id_token` grant: it
verifies the token's signature, issuer, audience and nonce, finds or makes the user as its own
redirect does, and issues the same session. [PRODUCT.md 11](../PRODUCT.md#11-mvp-scope-vs-beyond-mvp)
listed our own domain during Google sign-in beyond the MVP; the team moved it into the MVP.

## Decision

- The API is the OAuth client of Google. `GET /auth/google` sends the browser to Google's
  authorization endpoint with the API's own callback as the redirect URI, a PKCE challenge
  (S256), a `state` and a `nonce`; the verifier, the state and the nonce wait in the `opos_google`
  cookie, as the verifier did. The callback refuses a `state` that is not the cookie's, exchanges
  the code at Google's token endpoint with the client secret and the verifier, and hands the ID
  token, the access token that came with it and the nonce to Supabase Auth's `id_token` grant. Supabase Auth's session then goes into
  the cookies as before.
- The only authorized redirect URI of each environment's Google client is the API's
  `/auth/google/callback`. No Supabase address reaches a browser: this replaces the sentence of
  0004 that allowed the redirect of Google sign-in, and keeps the rest of 0004.
- The API reads the Google client's id and secret. Supabase Auth keeps its Google provider, whose
  client id is the audience it accepts in an ID token, and no longer allows a redirect to the API's
  callback.
- Brand verification waits for the designer's logo, and needs no change of the flow once it
  comes: every domain the app names is then `opos.land`'s.

## Alternatives

- **Brand verification alone, with the Supabase callback.** It needs the logo the platform does
  not have, and an authorized domain the team cannot verify; others report a rejection for the
  name of the `supabase.co` host. Even once verified, the address bar during the redirect still
  shows `supabase.co`.
- **A custom domain of Supabase.** No code to change, but a monthly cost on a paid plan the
  projects do not need yet. Once production moves to Pro it would still cost an add-on for a flow
  the API now runs itself.
- **Leaving it beyond the MVP.** Google sign-in would ask every visitor who chooses it to trust a
  host that looks like a scam, on the step where an attendee makes an account.
- **Verifying the ID token in the API and making the user through the admin API.** It would
  rebuild what the `id_token` grant does: the signature against Google's keys, the audience, the
  nonce, the link to an account of the same confirmed email address, and the session.
- **Google's sign-in button or One Tap in the browser**, which hand the ID token to the page. They
  load Google's script into the portal and the panel, a third party the portal runs only through
  the consent banner and the panel never
  ([0026](0026-run-a-tracker-only-with-consent-and-none-in-the-panel.md)), and the token would
  pass through the page.

## Consequences

- The API holds the Google client's secret: each deployment reads `google-client-id` and
  `google-client-secret` into the API as well as into Supabase Auth's settings.
- The Google client is set up by hand ([infra/SUPABASE.md](../../infra/SUPABASE.md), Google).
  Production's client takes the API's callback as a redirect URI before the release that carries
  this, and loses the Supabase callback after it; Supabase Auth's own redirect for Google then
  fails at Google, so nothing signs in through it.
- The `code` in the callback's query stays the one token in a query
  ([0152](0152-carry-a-token-after-the-hash-never-in-a-path-or-a-query.md)): Google issued it for
  the challenge of the verifier in the browser's cookie, and the API's client secret goes with it.
- A refusal from Google, from its token endpoint or from the `id_token` grant lands on the login
  page as before: `auth.over_request_rate_limit` for Supabase Auth's limit, `auth.google-failed`
  for anything else.
- The `id_token` grant counts against Supabase Auth's limit of token requests, the one a refresh
  spends, per visitor address, where its redirect counted against none of the API's calls.
- Locally, Google sign-in works with a personal Google client whose id and secret are in both
  `supabase/.env` and `apps/api/.env`. Google takes a plain `http` redirect URI only on
  `localhost`, so locally alone the callback may be named there and sends the browser on to the
  API's own address; without a client, the start of a sign-in returns to the login page with
  `auth.google-failed`.

## Sources

- Spec [0027 Google sign-in on our own domain](../specs/0027-google-sign-in-on-our-own-domain.md).
