# Supabase

An environment's Supabase project is made by hand. OpenTofu's `supabase` unit then changes what is
inside it: Auth's settings, TLS enforcement and the API's secret key
([0033](../docs/adr/0033-host-dev-on-the-teams-coolify-server-and-leave-productions-hosting-open.md)).
What the Management API's provider cannot reach is set once in the dashboard, below. The steps are
for Dev; another environment follows them with its own names. They are step 6 of
[setting up an environment](README.md#set-up-an-environment).

## The project

1. Make Dev's project, Free, in the EU, in an organisation of its own whose owner has a Free
   project left ([0113](../docs/adr/0113-run-every-supabase-project-on-the-free-plan-until-production-needs-pro.md)), and enter the database password it is made with:

   ```sh
   mise run deploy:secret:set dev supabase-db-password
   ```

2. Database, Settings: turn off the automatic RLS of new tables (the migrations set RLS).
3. JWT Keys: make an ES256 signing key the current one, then revoke the legacy secret.
4. API Keys: turn off the legacy keys.
5. Write the project's reference into `supabase.ref` of `live/dev/env.yaml`, and the host of its
   session pooler, in Connect, Session pooler, into `supabase.pooler_host`.

## The access token

The `supabase` unit reaches the Management API with a personal access token, read from Secret
Manager on an operator's machine for the length of a run. Nothing deployed uses it: when it expires,
Dev keeps running, and only the unit's plan and apply fail until a new one is entered. A token
scoped to one project lasts days, so expect a new one before most applies: `deploy:plan` and
`deploy:apply` try it before planning, when they reach the unit, and stop first if Supabase no
longer knows it.

Under your account, Access Tokens, make a token scoped to Dev's project alone, with an expiry, and
with these permissions and no others:

| Permission                | Access     | For                                                     |
| ------------------------- | ---------- | ------------------------------------------------------- |
| `auth_config`             | read-write | Auth's settings                                         |
| `project_admin`           | write      | Auth's settings: the API asks for it beside the above   |
| `database_ssl_config`     | read-write | TLS enforcement                                         |
| `api_gateway_keys`        | read-write | the API's secret key: make, read, replace and delete it |
| `api_gateway_keys_secret` | read       | the API's secret key: read its value                    |

The names are those of the Management API's reference, which lists the permission each endpoint
needs. Enter the token, and enter a new one the same way before it lapses:

```sh
mise run deploy:secret:set dev supabase-access-token
```

## Google

Google sign-in uses the team's Google Cloud project, which every environment shares. It is set up
by hand: Google has no API that makes an OAuth client for signing in with Google, so no unit
manages it. The API runs the sign-in: Google returns the visitor to the API's own callback, and
the API hands Google's ID token to Supabase Auth, which takes the client id as its audience
([0168](../docs/adr/0168-run-google-sign-in-in-the-api-and-hand-supabase-auth-the-id-token.md)).

1. Once for every environment, in Google Auth Platform:
   - Branding: the app name `OPOS`, a support address and the authorized domain `opos.land`.
   - Audience: External, as anyone with a Google account signs in. While the app is in testing,
     only its listed test users can; publish it before production offers Google sign-in.
   - Data access: no scope beyond `openid`, `email` and `profile`, which need no verification.

2. Clients: make Dev's own client, of the type Web application, named `opos-dev`, with one
   authorized redirect URI, the callback of Dev's API:
   `https://api.dev.opos.land/auth/google/callback`; production's takes
   `https://api.opos.land/auth/google/callback`. The client needs no JavaScript origin. Copy its
   secret as it is made: Google shows it only then.

3. Enter the client, which the `supabase` unit and the API's secret both read:

   ```sh
   mise run deploy:secret:set dev google-client-id
   mise run deploy:secret:set dev google-client-secret
   ```

To replace the secret, add a new one to the client, enter it and apply the `supabase` unit. The API
reads the secret when its pods start, from the `api` secret that External Secrets refreshes every
hour, so a rollout alone proves nothing. With `kubectl` by hand ([README](README.md#commands),
`tool:kubeconfig`), make it refresh, wait for a refresh later than the request, check that the
secret holds the new value without printing it, and only then replace the pods:

```sh
asked="$(date -u +%Y-%m-%dT%H:%M:%SZ)" && sleep 1   # the refresh time counts whole seconds
kubectl -n opos annotate externalsecret api force-sync="$(date +%s)" --overwrite
until [[ "$(kubectl -n opos get externalsecret api -o jsonpath='{.status.refreshTime}')" > "$asked" ]]; do
  sleep 5
done
# The two hashes match: the first of the secret, the second of the new value, typed unseen
kubectl -n opos get secret api -o jsonpath='{.data.GOOGLE_CLIENT_SECRET}' | base64 -d | sha256sum
read -rs new && printf %s "$new" | sha256sum && unset new
kubectl -n opos rollout restart deployment/api
kubectl -n opos rollout status deployment/api
```

Argo CD then restores the deployment's template, which rolls the pods once more with the same
value. Only then disable the old secret.

To move a client from Supabase's callback, `https://<supabase.ref>.supabase.co/auth/v1/callback`,
to the API's:

1. Add the API's callback to the client, beside Supabase's: Dev's before the merge into `develop`
   that carries the move, which releases Dev, and production's before its release.
2. Once the release runs, apply the `supabase` unit, which takes the API's callback out of
   Supabase Auth's allowed redirects; applied earlier, the API still running Supabase's flow
   could not return from it.
3. Sign in with Google there by hand, then remove Supabase's callback from the client.

Rolling back to a release before the move needs both of Supabase's settings back: its callback
in the client, and the API's callback among Supabase Auth's allowed redirects, which an apply of
the `supabase` unit from that release's commit restores. One without the other leaves Google
sign-in broken.

Locally a personal client takes `http://localhost:3001/auth/google/callback`, since Google takes a
plain `http` redirect URI on `localhost` alone, with `GOOGLE_REDIRECT_URI` of `apps/api/.env`
naming it; its id and secret go into `supabase/.env` and `apps/api/.env`.

## Changes

- **Auth's settings** go into `supabase/config.toml` and `modules/supabase/auth.json` together,
  which `scripts/supabase-auth.test.mjs` checks, and reach Dev's project with an apply, before the
  release that needs it.
- **The API's secret key** is made by the unit into the secret `supabase-secret-key`, and in
  production the key of the metrics, which the cluster's agent reads, into `supabase-metrics-key`:
  raise `supabase.secret_key_version` in `env.yaml` and apply to replace both, then apply
  `cluster-addons` so that the agent reads the new one.
