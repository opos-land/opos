# Coolify

Dev runs on the team's Coolify server, which is shared: its owner makes Dev's project, and the
units change only what is inside it
([0033](../docs/adr/0033-host-dev-on-the-teams-coolify-server-and-leave-productions-hosting-open.md)).
The steps are for Dev; another environment follows them with its own names. They are step 7 of
[setting up an environment](README.md#set-up-an-environment).

## The project

Ask the owner of the server to make Dev's project, `opos-dev`, and to set API access to Enabled
(Settings, Advanced).

## The tokens

Create Coolify's API token for OpenTofu and enter it. Under Keys & Tokens, API Tokens, select New
token, with access to Dev's project alone, the permissions `read`, `read:sensitive`, `write`,
`delete` and `deploy`, and an expiry of at most a year; before it lapses, enter a new token the same
way.

```sh
mise run deploy:secret:set dev coolify-api-token
```

CI holds no token: Coolify's API answers only the addresses its allowlist names. The release job
signs a push to the application's webhook with `release-webhook-secret`, which OpenTofu generates,
sets on the application and copies into GitHub
([0075](../docs/adr/0075-release-dev-from-ci-through-a-signed-webhook.md)).

Coolify creates a resource on the server it runs on only for an admin of the server's team, with a
token that reaches every project there. So the owner of the server runs each apply that creates a
service, the first of `cache` and `deployment` and any that replaces one, with such a token of their
own, passed for that command alone and kept nowhere else:

```sh
COOLIFY_TOKEN=<the owner's token> mise run deploy:apply dev --no-plan
```

While `COOLIFY_TOKEN` is set, the units use it instead of `coolify-api-token`. Every other run, by
any operator, uses `coolify-api-token`: changing, deploying and deleting what exists needs no more.

## The addresses

Write the dashboard's address, the server's id (Servers, then the server's page), its public
addresses and the project's id (in the address of the project's page) into the `coolify` block of
`live/dev/env.yaml`.
