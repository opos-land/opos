# Infrastructure

The deployed environments, described in OpenTofu units that Terragrunt runs. The rules are in
[ARCHITECTURE.md](../docs/ARCHITECTURE.md#environments); the reasons in the records it links.
`live/dev` is the Dev environment.

| Path                                      | Holds                                                                                                                                                                               |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE.md`                             | setting up a Supabase project by hand, and its access token                                                                                                                         |
| `BACKUPS.md`                              | production's backups: the key pair that encrypts them, Dev's copy and the monthly restore drill                                                                                     |
| `root.hcl`                                | what every unit shares: the state, its encryption, the Scaleway provider                                                                                                            |
| `cluster.hcl`                             | the Kubernetes and Helm providers of an environment's cluster, by its kind, for the units that change what runs in it                                                               |
| `supabase.hcl`                            | the Supabase provider, for the units that change what is inside a Supabase project                                                                                                  |
| `cloudflare.hcl`                          | the Cloudflare provider, for the units that write the records of a zone and its inbound mail at Cloudflare                                                                          |
| `modules/`                                | the OpenTofu modules, each with its committed provider lock file                                                                                                                    |
| `units/`                                  | the catalog: one unit per module, configured by the values a stack hands it                                                                                                         |
| `live/<environment>/env.yaml`             | the one place an environment is configured: plain settings and the names of its secrets                                                                                             |
| `live/<environment>/terragrunt.stack.hcl` | the environment's units, generated into `.terragrunt-stack` on every run                                                                                                            |
| `docker/`                                 | the images of a deployment: the API, the database tools, and the panel, the portal and the admin application behind Caddy, and the server that fills the head of the portal's pages |
| `k8s/`                                    | the manifests of OPOS's workloads in the clusters of Dev and production, which Argo CD deploys from the commit `release/dev` or `release/production` names                          |

## Commands

The deploy commands run [scripts/deploy.mjs](../scripts/deploy.mjs), `infra:graph`
[scripts/infra-graph.mjs](../scripts/infra-graph.mjs), `tool:argo`
[scripts/tool-argo.mjs](../scripts/tool-argo.mjs), `tool:gatus`
[scripts/tool-gatus.mjs](../scripts/tool-gatus.mjs), `tool:kubeconfig`
[scripts/tool-kubeconfig.mjs](../scripts/tool-kubeconfig.mjs), `errors`
[scripts/errors.mjs](../scripts/errors.mjs) and `tool:errors`
[scripts/tool-errors.mjs](../scripts/tool-errors.mjs); each also runs as `pnpm <name>`
where mise's tools are on the path, and mise installs every tool they drive
([0070](../docs/adr/0070-run-the-deploy-commands-as-node-scripts.md)). Read the plan before every
apply. An agent never runs a
command that changes anything, bootstrap, access:grant, access:revoke, apply, import, secret:set,
secret:check, recovery:copy or destroy, nor secret:get, tool:argo or tool:errors, which print a secret.

| Command                                                      | Does                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **On your machine, without signing in**                      |                                                                                                                                                                                                                                                                                                                                                                         |
| `mise run infra:check`                                       | checks the format, validates every unit, and builds the manifests of Dev and production and checks them against the schemas of their kinds                                                                                                                                                                                                                              |
| `mise run infra:images`                                      | builds the images as a release does and tries the API and the frontends; CI's `images` job runs it on every run                                                                                                                                                                                                                                                         |
| `mise run infra:lock`                                        | rewrites the modules' provider lock files after a provider's version changed                                                                                                                                                                                                                                                                                            |
| `mise run infra:graph <environment> [--open]`                | writes `infra/live/<environment>/.terragrunt-graph.html`, a page to open in a browser with two views read from the code: the deployment, its containers, hosts, DNS records, secrets and what each reaches; and the stack, its units in apply order, what passes between them, their modules and the wiring mistakes it finds; `--open` opens it in the default browser |
| **Signed in**                                                |                                                                                                                                                                                                                                                                                                                                                                         |
| `mise run deploy:login <environment>`                        | signs you in to Scaleway and GitHub, unless you are; the key lasts 24 hours                                                                                                                                                                                                                                                                                             |
| `mise run deploy:plan <environment> [unit]`                  | shows the plan of each unit an apply would change, and names those waiting for units not applied yet, or not since an output they read was added; `--save` plans as an apply does and keeps the plans                                                                                                                                                                   |
| `mise run deploy:apply <environment> [unit]`                 | plans, asks and applies those plans, in rounds while some units wait for others to be applied; `--saved` applies the plans `deploy:plan --save` kept; `--no-plan` asks once and applies with no plan shown                                                                                                                                                              |
| `mise run deploy:output <environment> [unit]`                | prints the units' outputs                                                                                                                                                                                                                                                                                                                                               |
| `mise run deploy:secret:set <environment> <name> [--echo]`   | reads a secret's value without echo, or shown with `--echo` for an address or a URL, and stores it                                                                                                                                                                                                                                                                      |
| `mise run deploy:secret:get <environment> <name>`            | prints a secret's current value, and only it, for a password manager or the clipboard                                                                                                                                                                                                                                                                                   |
| `mise run deploy:secret:check <environment>`                 | checks what External Secrets may read: its key reads each secret the workloads use and is refused every other, and every ExternalSecret of `opos` syncs again; an apply of `shared` runs it by itself                                                                                                                                                                   |
| `mise run deploy:recovery:copy <environment>`                | copies the state's passphrase, the secrets `env.yaml` names and every unit's state into one item of Bitwarden ([State](#state)); `--collection <id>` makes it in an organisation's collection, `--folder <name or id>` in a folder                                                                                                                                      |
| `mise run deploy:cache:run <environment> <task>...`          | runs turbo tasks with the environment's remote cache, reading it and writing to it; the writing token and the signing key reach turbo for that run alone                                                                                                                                                                                                                |
| `mise run deploy:destroy <environment> <unit>`               | destroys one unit, after showing its plan and asking                                                                                                                                                                                                                                                                                                                    |
| `mise run deploy:import <environment> <unit> <address> <id>` | hidden; takes an object that exists but no state holds into a unit's state, as a DNS record made by hand before the unit wrote it                                                                                                                                                                                                                                       |
| `mise run tool:argo <environment>`                           | hidden; prints the admin's password of Argo CD and opens its web view through a port-forward, until Ctrl-C; it refuses Dev, whose Argo CD is the shared cluster's                                                                                                                                                                                                       |
| `mise run tool:gatus <environment>`                          | hidden; opens the outside watcher's page, Gatus, through a port-forward at `http://localhost:8081`, until Ctrl-C; Dev's alone runs one                                                                                                                                                                                                                                  |
| `mise run tool:kubeconfig <environment>`                     | writes the kubeconfig of the environment's cluster to `infra/live/<environment>/.kubeconfig.yaml`, for `kubectl` by hand, and prints the `export KUBECONFIG=` that points at it; for Dev also the `ssh` command of the tunnel to keep open while `kubectl` runs                                                                                                         |
| `mise run errors <environment> [command]`                    | reads the error tracker through a port-forward, with the token that may only read: the open issues of every project, `issue <id>` one of them, `events <id>` its latest event with its release and its stack; `--json` prints what the tracker answered                                                                                                                 |
| `mise run tool:errors <environment>`                         | hidden; prints the password of the error tracker's account and opens its web view through a port-forward on `http://localhost:8000`, until Ctrl-C                                                                                                                                                                                                                       |
| **As an administrator of the Scaleway organisation**         |                                                                                                                                                                                                                                                                                                                                                                         |
| `mise run deploy:bootstrap <environment>`                    | makes the state's bucket and passphrase and the project of the bucket of uploaded files, and registers the domain                                                                                                                                                                                                                                                       |
| `mise run deploy:apply <environment> shared`                 | makes the group of the people who run the commands, with its rights, then checks what External Secrets may read                                                                                                                                                                                                                                                         |
| `mise run deploy:access:grant <environment> <email>...`      | puts people into that group                                                                                                                                                                                                                                                                                                                                             |
| `mise run deploy:access:revoke <environment> <email>...`     | takes people out of it                                                                                                                                                                                                                                                                                                                                                  |

Without a unit, plan and apply run every unit but `shared`, which needs the organisation's
administrator rights.

## Set up an environment

The steps for Dev; another environment follows them with its own names.

1. Create the Scaleway project `opos-land-dev` and invite the people who will run the commands to
   the organisation. Write the project's name, id and region into the `scaleway` block of
   `live/dev/env.yaml`.

2. Make the state's bucket and passphrase and the project `dev-opos-land-files`, which holds the
   bucket of uploaded files alone, and register the domain:

   ```sh
   mise run deploy:bootstrap dev
   ```

   It writes the files project's id into `files.project_id` of `live/dev/env.yaml`, to commit, and
   prints the TXT record of the next step; run it again to print the record again
   ([0069](../docs/adr/0069-keep-an-environments-uploaded-files-in-a-scaleway-project-of-their-own.md)).

3. In the `opos.land` zone at Cloudflare, add the TXT record within 48 hours of the first bootstrap:

   ```text
   _scaleway-challenge.dev  TXT  <the token the bootstrap printed>
   ```

   Once Scaleway has validated the domain, and within 14 days of the first bootstrap, add the
   delegation, DNS only, and remove the TXT record. Never before the validation: the delegation
   hides the TXT record.

   ```text
   dev  NS  ns0.dom.scw.cloud
   dev  NS  ns1.dom.scw.cloud
   ```

   Check that `dig +short NS dev.opos.land` prints those two. `opos.land` has no `CAA` record, so
   Let's Encrypt may issue its certificates. If one is ever added, add this one beside it:

   ```text
   opos.land  CAA  0 issue "letsencrypt.org"
   ```

4. Make the group of the people who run the commands and put them into it:

   ```sh
   mise run deploy:login dev
   mise run deploy:plan dev shared
   mise run deploy:apply dev shared
   mise run deploy:access:grant dev <email>...
   ```

   Run `access:grant` again to add someone, and `mise run deploy:access:revoke dev <email>...` to
   take someone out.

   The shared unit also makes the key the API sends mail with, straight into the secret
   `smtp-password`, and the API's key of the bucket of uploaded files, which may use its objects and
   nothing else, straight into the secret `files-secret-key`; it gives the operators' group Object
   Storage in the files project too.

5. Make the secrets. The entered ones stay without a value until they are entered below.

   ```sh
   mise run deploy:apply dev secrets
   ```

6. Set up Dev's Supabase project: [SUPABASE.md](SUPABASE.md).

7. Have Dev's cluster from its managers. It is a k3s cluster in a VM on the Proxmox server, made
   and kept by the repository that manages it, with add-ons it shares with its other tenants; OPOS
   installs no chart there
   ([0158](../docs/adr/0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md)). It holds:
   - Traefik, with the IngressClass `traefik`, and the server forwarding TCP 80 and 443 of
     `cluster.ipv4` to it, IPv4 alone; nothing else reaches the VM's port 6443.
   - cert-manager with the ClusterIssuer `letsencrypt`, External Secrets in the namespace
     `cluster.external_secrets_namespace` and Argo CD in `cluster.argo_cd_namespace`.
   - OPOS's namespaces, `opos`, `turbo-cache`, `backups` and `watch`, which its managers make and
     keep: OPOS's units read them and never make or delete one. Their pods meet Pod Security's
     `restricted` level, which the managers enforce on all four.
   - k3s's local volumes, with room for `cache.volume_size`, `backups_pull.volume_size` and the
     error tracker's 5 GiB.
   - The names OPOS writes left to it: the ClusterSecretStore `scaleway`, the Secret
     `scaleway-secret-manager` beside External Secrets, the AppProjects `opos` and `release` and
     the Application `release`. The cluster's own rules admit them only as OPOS's units write
     them; OPOS leaves Argo CD's `default` project alone.
   - The API server at `cluster.api_address`, reached through SSH on `cluster.ssh_port` of
     `cluster.ssh_host`, which admits only the users its managers let in, each with a key through
     ssh-agent and a `User` for the host in `~/.ssh/config`. The scripts' ssh asks nothing: check
     the host's key once with the cluster's managers, as
     `ssh -p <cluster.ssh_port> <cluster.ssh_host> true` asks it, before the first command.
   - Enter the kubeconfig the cluster's managers gave OPOS, a ServiceAccount's token for the
     server `https://127.0.0.1:<cluster.tunnel_port>`, in base64 on one line, piped in rather than
     pasted: the prompt reads one line, and a paste of several leaves the rest to the shell.
     Enter it again whenever they replace it.

     ```sh
     base64 -w0 <the file> | mise run deploy:secret:set dev cluster-kubeconfig
     ```

   The deploy commands open the tunnel to the API themselves for the units that reach the
   cluster, and close it when they end.

8. Apply the rest. The `github` unit needs your GitHub account to administer the repository, and
   the key of the Stripe sandbox of CI entered first ([Secrets](#secrets)): it fails while
   `stripe-sandbox-key` has no value. The `mail` unit waits until Scaleway has validated the
   domain's records, up to an hour.

   An apply plans the units, asks and applies exactly those plans. A plan for an apply takes no
   mocked outputs, so a unit plans only once the units it reads are applied: without a unit named,
   the apply goes in rounds, each planning the units still waiting, asking once and applying those
   that planned, until every unit is applied. With no plan shown (`--no-plan`), one answer covers
   every unit, each planned and applied after the units it reads.

   ```sh
   mise run deploy:apply dev --no-plan
   ```

   The `files`, `registry`, `cluster-tenant` and `github` units wait if an administrator has not
   applied `shared` since step 4, or since a change of its keys, which writes `smtp-password`, `files-secret-key` and the keys of the
   registry and of External Secrets, and lets the operators keep the bucket: a round then plans
   nothing, and the apply stops there. `deploy:plan` alone mocks what is not applied yet, to
   preview the whole stack.

   The rounds make the records, then External Secrets' key in the cluster, then its
   configuration, Argo CD's root application among it, then the remote cache and the copy of the
   backups. The hosts' certificates follow on their own once their records resolve.

9. An administrator of the repository applies the ruleset of `release/dev`,
   `protect-release-dev.json` ([The repository on GitHub](#the-repository-on-github)).

10. Release the head of `develop` (`gh workflow run release-dev.yml --ref develop`), then check the
    remote cache and the deployment, below.

## The remote cache

The `cache` and `github` units run the Turborepo cache and give CI its tokens
([0111](../docs/adr/0111-let-operators-write-to-the-turborepo-remote-cache-from-their-machines.md)).
Until they are applied, CI runs without it. An operator shares what their machine computes with
`mise run deploy:cache:run dev <task>...`, such as `mise run deploy:cache:run dev test`, after
`mise run deploy:login dev`: it reads and writes the cache as a push to `develop` does. The pre-push
hook runs it, and signed out it runs on the local cache after a three-second warning.

| Check                                                                                          | Expect                                                       |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| the `cache` and `cache-ro` Deployments of the namespace `turbo-cache`, after the first apply   | available                                                    |
| a `PUT` to `https://cache-ro.dev.opos.land/v8/artifacts/<id>?slug=opos` with the reading token | `403`                                                        |
| the `check` job of a push to `develop`                                                         | "Remote caching enabled", and artifacts on the volume        |
| the `check` job of a pull request after it                                                     | remote hits in the "Turbo cache" table of its summary        |
| the `check` job of a pull request from a fork                                                  | green, without the remote cache                              |
| the `check` job of a pull request into `main`                                                  | every task computed, no cache hit                            |
| `mise run deploy:cache:run dev test`, then again after deleting `.turbo/cache`                 | "Remote caching enabled", and the second run all remote hits |

- To empty the cache, delete the PersistentVolumeClaim `artifacts` of the namespace `turbo-cache`
  and apply `cache` again. The server never evicts on its own.
- To invalidate everything in it, raise the number of `turbo-signature-key` in `env.yaml` and apply.

## The deployment

Dev runs as a tenant of a k3s cluster in a VM on the team's Proxmox server, whose add-ons and
Argo CD its managers install and share with the cluster's other tenants, and whose namespaces they
make; OPOS's units write only its key, its configuration and the workloads of the cache and the
backups' copy there. Argo CD deploys the workloads of [k8s](k8s) through the overlay
`k8s/overlays/dev` from the commit `release/dev` names
([0158](../docs/adr/0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md),
[0159](../docs/adr/0159-release-dev-as-images-of-ci-that-argo-cd-deploys-from-release-dev.md)).

| Service | Address                       |
| ------- | ----------------------------- |
| portal  | `https://dev.opos.land`       |
| panel   | `https://panel.dev.opos.land` |
| api     | `https://api.dev.opos.land`   |
| admin   | `https://admin.dev.opos.land` |
| mail    | `https://mail.dev.opos.land`  |
| watch   | `https://watch.dev.opos.land` |

- **Files.** The API keeps uploaded files in the bucket of the `files` unit, `files.bucket` in
  `env.yaml`, in a project of its own; its key may read, write and delete objects there and
  nothing else. The bucket is private, encrypted at rest, and keeps a removed or replaced object's
  earlier version for `files.noncurrent_days`, which an operator restores with an S3 client under
  their own key. Images go through the deployment's own imgproxy, which no host routes to.
- **Page heads.** The `portal-head` workload answers the document of each of the portal's pages
  with that page's head, read from the API's public routes; the portal asks it inside the cluster.
  No host routes to it and it holds no secret. With it stopped the portal opens all the same, from
  its plain document
  ([0091](../docs/adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md)).
- **Mail.** Dev's mail never leaves the cluster: the API sends it to Mailpit, the `mail` workload of
  Dev's overlay, whose inbox is at its address. The `mail` unit still keeps the domain's records
  for a deployment that sends.
- **The watcher.** Gatus, in the namespace `watch`, watches production from outside, at another
  provider than the one production runs at
  ([0192](../docs/adr/0192-watch-production-from-outside-with-gatus-on-devs-k3s.md)). It asks
  every minute for the portal, the panel, the admin application and the API over https, checking
  status, response time and certificate, and for the same names from one of Cloudflare's
  authoritative servers; three misses in a row alert. It also takes the heartbeat that
  production's Cockpit pushes about every two minutes: a gap of five to ten minutes without one
  alerts at once. Alerts go to Discord; no mail, because no sender outside Scaleway exists yet
  ([406](https://github.com/opos-land/opos/issues/406)).
  Only `https://watch.dev.opos.land/health` and the heartbeat's push path are routed; the rest of
  Gatus, the probes of public hosts with their response times, no secret, is not routed but is
  reached inside the shared cluster. An operator opens the page with
  `mise run tool:gatus dev`, which keeps its tunnel until Ctrl-C. The unit waits for two secrets with a value, and a whole apply of Dev
  stops at it until both are entered. In order:
  1. `mise run deploy:apply dev secrets`, which makes the two secrets the unit reads, empty.
  2. `watch-discord-webhook`: a webhook made in Discord for the alert channel,
     `mise run deploy:secret:set dev watch-discord-webhook`.
  3. `mise run deploy:apply production secrets`, which generates production's `heartbeat-token`.
  4. `heartbeat-token`: production's value under the same name, as Dev holds a copy of
     production's backups key ([BACKUPS.md](BACKUPS.md)). An operator of both environments copies
     it by hand: `mise run deploy:secret:get production heartbeat-token`, then
     `mise run deploy:secret:set dev heartbeat-token`.
  5. `mise run deploy:apply dev records`, the name `watch.dev.opos.land`, then
     `mise run deploy:apply dev watch`.
  6. Once `https://watch.dev.opos.land/health` answers, `mise run deploy:apply production cockpit`,
     whose alert manager then pushes to `cockpit.watcher_url`, then
     `mise run deploy:apply production cluster-addons`, whose Alloy probes the watcher back.
- **Basic auth.** The portal, the panel, the admin application and the mail's inbox ask for the
  user `opos` and the value of the secret `basic-auth-password`:
  `mise run deploy:secret:get dev basic-auth-password`. Rotate it by raising its number in
  `env.yaml` and applying; the workloads read it at their next rollout.
- **A release.** Once the checks of a push to `develop` passed, the `release` job of CI builds the
  images of its commit with Dev's addresses, pushes them to Dev's registry and writes the commit
  into `release/dev`; Argo CD runs the database steps and rolls the release out. The job then waits
  up to 20 minutes for the API to name that commit, and fails when it does not; why a sync failed
  is in the shared Argo CD, whose web view the repository that manages the cluster opens
  (`mise run ui:argocd` there): OPOS's kubeconfig may not port-forward into it. A rollback is a revert on `develop`.
- **The commit Dev runs.** Every answer of the API names the commit of its release in its
  `X-Opos-Commit` header: `curl -sI https://api.dev.opos.land/health | grep -i x-opos-commit`.
  The frontends name theirs past basic auth (`curl -sI -u opos:<password> https://dev.opos.land`).
- **A release by hand.** When Dev missed the head of `develop`, as after a failed build or a
  cluster made anew, run the `release-dev` workflow on `develop`
  (`gh workflow run release-dev.yml --ref develop`, or Actions, "Run workflow"). It releases the
  head once CI's checks of its push passed, and refuses it otherwise. Argo CD does not try again a
  commit whose sync failed, such as one that needed a unit applied first: after the apply, run the
  workflow, whose run marks the release anew so Argo CD syncs it again and every pod rolls out.
- **A change of the add-ons** is the cluster's managers', in the repository that manages it.
- **A change of a setting** is an operator's apply of `cluster-config`; the workloads read a
  changed setting at their next rollout.
- **A change of Supabase Auth's settings:** [SUPABASE.md](SUPABASE.md#changes).
- **Demo data.** Every release runs the seed in the database steps, after the verification and
  before the API starts: it writes the demo rows and the demo accounts' passwords back as the seed
  has them, and a failed seed fails the release.
- **Admins.** `mise run deploy:admin:grant dev <email>` and `deploy:admin:revoke`, as in
  production.
- **`kubectl` by hand.** `mise run tool:kubeconfig dev` writes the kubeconfig and prints the `ssh`
  command of the tunnel; keep it open in another shell while `kubectl` runs.
- **Errors.** Dev runs its own error tracker, as production does ([The error tracker](#the-error-tracker));
  its alerts reach Mailpit alone.

| Check, after the first release                   | Expect                                                          |
| ------------------------------------------------ | --------------------------------------------------------------- |
| the log of the `database-steps` Job              | the roles, the migrations, the verification and the seed passed |
| `https://api.dev.opos.land/health`               | `200`, without basic auth, and `X-Opos-Commit` the commit       |
| the portal, the panel and the admin application  | a certificate of Let's Encrypt, basic auth, then the app        |
| a sign-up on the portal                          | the confirmation mail in `https://mail.dev.opos.land`           |
| the `imgproxy` and `portal-head` Deployments     | available                                                       |
| `https://watch.dev.opos.land/health`             | `200`, without basic auth                                       |
| the source of an edition's page on the portal    | a title that names the edition, and `og:title` in its head      |
| the `release` job of a push to `develop`         | "Dev runs" and the commit                                       |
| the `errors` Deployment and the `sourcemaps` Job | available, and the Job succeeded after the sync                 |

The API and the database steps reach the project through Supavisor's session mode, over IPv4
([0115](../docs/adr/0115-reach-postgres-through-supavisors-session-mode-with-verified-tls.md)). If
the database steps answer `tenant/user ... not found`, `supabase.pooler_host` of `env.yaml` names
another region's host than the project's.

## Production

Production runs in a Kapsule cluster of its own: the units of `live/production` make the cluster,
its add-ons, the buckets, the mail and the records of `opos.land` at Cloudflare; Argo CD deploys
the workloads of [k8s](k8s) from the commit `release/production` names
([spec 0020](../docs/specs/0020-production-deployment.md)). Its first deployment, by operators,
never by an agent:

1. **Projects.** An administrator of the Scaleway organisation makes the project
   `opos-land-production` and writes its id into `scaleway.project_id` of `live/production/env.yaml`;
   then `mise run deploy:bootstrap production`, which makes the state, the files project and the
   backups project and writes their ids. Commit them.
2. **Cloudflare.** In the dashboard of `opos.land`, make an API token with, for the zone `opos.land`
   alone, Zone Read, DNS Edit, Zone Settings Edit and Email Routing Rules Edit, and, for its account
   alone, Email Routing Addresses Edit and Workers Scripts Edit, and nothing else
   ([0198](../docs/adr/0198-route-every-address-of-opos-land-to-the-operators-through-an-email-worker.md));
   write the zone's id into `cloudflare.zone_id`. Cloudflare issues a token by hand alone.
3. **Operators.** As in Dev's steps 4 and 5: `deploy:apply production shared` by the administrator,
   `deploy:access:grant`, then `deploy:apply production secrets`, and each entered secret:
   `cloudflare-api-token`, `supabase-access-token`, `supabase-db-password`, `google-client-id`,
   `google-client-secret`, `backups-identity` with its public key ([BACKUPS.md](BACKUPS.md)), and
   `alert-emails`, the addresses the alerts reach beside the operators', and
   `alert-discord-webhook`, the webhook of the Discord channel the critical ones reach, and
   `mail-forward-to`, the operators' own addresses every address of the zone is forwarded to, split
   by commas or lines; the three with `--echo`. The secret `heartbeat-token` is generated by that apply; Dev's step enters it there
   ([The deployment](#the-deployment), the watcher).
4. **Supabase.** A Free project in `eu-central-1`, in an organisation of its own owned by the
   operators ([SUPABASE.md](SUPABASE.md)); its reference and its session pooler's host into
   `supabase`. The Google client is a production one, with the consent screen published.
5. **The zone's own records.** `opos.land` already answers with records made by hand. The `dns`
   unit adopts each one at a name it writes, the apex's `A` record and the SPF among them, and
   changes it to what it says; its plan shows them as imported. It stops instead when a name holds
   two records it would replace, or an `AAAA` record beside a host: delete the extra ones in
   Cloudflare. Anything else the unit does not name stays as it is, but for the zone's mail: delete
   the MX records of any other provider in Cloudflare, since Email Routing does not start beside
   them and the plan stops while one is there.
6. **The operators' address**, where alerts and Let's Encrypt write, into `operators.email`.
7. **Apply the rest:** `mise run deploy:apply production`. It goes in rounds: the cluster and the
   buckets first, then the records, which wait up to an hour for Transactional Email's validation,
   then the cluster's add-ons, then its configuration, Argo CD's root application among it.
   The records' round makes a destination of each address of `mail-forward-to`, and Cloudflare
   mails each a link that its holder follows; until then the Worker cannot forward to it. Then
   `dig TXT opos.land` shows one SPF record, naming both `_spf.mx.cloudflare.net` and
   Transactional Email: Email Routing may rewrite that record or add one as it starts. A rewritten
   record the next apply writes back, once it is unlocked in Email Routing's settings if the apply
   is refused; a second one stops the plan, and is deleted in Cloudflare.
8. **The release App and the rulesets**, which let it alone update `release/production` and write a
   tag ([0124](../docs/adr/0124-write-productions-release-as-a-github-app-of-the-organisation.md)).
   An owner of the organisation makes it at
   `https://github.com/organizations/opos-land/settings/apps/new`: any homepage, the webhook off,
   the repository permission Contents read and write and no other, installable only on this
   account. Its id and client id go into `github.release_app` of `env.yaml` and its id into
   `bypass_actors` of `.github/rulesets/protect-release-production.json` and
   `protect-release-tags.json`; commit them. Install it on
   `opos-land/opos` alone and generate a private key, then, with the `.pem` on one line:
   `awk '{printf "%s\\n", $0}' <key>.pem`, enter it in
   `mise run deploy:secret:set production release-app-private-key` and delete the file.
   `deploy:apply production secrets` first when the secret is new, `deploy:apply production github`
   after. An administrator of the repository then applies the rulesets:
   `gh api --method POST repos/opos-land/opos/rulesets --input .github/rulesets/protect-release-production.json`
   and the same with `protect-release-tags.json`. A new key is made in the App's settings, entered
   the same way and applied, and the old one deleted there.
9. **The first release.** A pull request from `develop` into `main`, merged with a merge commit;
   once its checks passed, or were skipped on the tree `develop`'s push checked, approve the
   `release-production` job in the environment `production`. It builds the
   images, writes `release/production`, and waits for the API to name the commit.
10. **Dev's copy and a drill** ([BACKUPS.md](BACKUPS.md)) before production is announced.

Argo CD's view of a sync, through the operator's own key: `mise run tool:argo production` prints
the admin's password and opens `http://localhost:8080` through a port-forward, which Ctrl-C closes.
For `kubectl` by hand, `mise run tool:kubeconfig production` writes the cluster's kubeconfig to
`infra/live/production/.kubeconfig.yaml` and prints the `export KUBECONFIG=` that points at it;
`tool:argo` writes the same file.

Cockpit's Grafana (the console's Cockpit, then Open dashboards, signed in with the operator's
Scaleway account) is read from OPOS home of the folder OPOS, which lists the dashboards of what
production runs on: its own, Kubernetes, the load balancer, Transactional Email, Secret Manager and
Cockpit. The folder Scaleway holds those of every other product, and a sync brings back any taken
out of it. An operator signs in as an Editor, who cannot set the home of everyone: each makes OPOS
home their own in their profile's preferences. The pods' logs are in the dashboard OPOS pods' logs;
Argo CD's Logs in Cockpit opens it on a pod, a workload or the whole application. The cockpit unit
writes the dashboards with the operator's own key, which the deploy commands hand it as an ephemeral
variable, and syncs Grafana's data sources after it replaces the source or the alert manager. A
dashboard of Scaleway's that shows no data comes back after a sync:
`scw cockpit grafana sync-data-sources project-id=<project id>`.

The alerts reach by mail the operators' address and those entered into `alert-emails`, split by
commas or lines; a person's address is entered there, never written into the repository, and the
cockpit unit's next apply sends to a changed list. The critical ones also reach the Discord
channel whose webhook is entered into `alert-discord-webhook`: the cockpit unit adds it to the
configuration Scaleway writes into the alert manager, with `scripts/cockpit-alert-manager.mjs`, after
each change of the mail's addresses, which Scaleway answers by writing that configuration again
([0157](../docs/adr/0157-alert-on-production-from-metrics-and-logs-pushed-to-cockpit.md)):
OPOS's rules in `modules/cockpit/rules`, one group a file, which the cockpit unit sends to the rulers of the
metrics and logs sources with the operator's own key on every change of a file. A rule reads only
what the agent in the namespace `alloy` keeps, by name, of the job it scrapes; a new metric goes
into the agent's keep rule of its job in `modules/cluster-addons/alloy.alloy` in the same change,
and `scripts/alerts.test.mjs` fails until it does. Each rule and each sample are billed, a rule
whatever it holds: a new problem is a branch of the rule of its severity, named in its `problem`
label, never a rule of its own, and Scaleway's alerts stay off. The one rule of its own is
`Heartbeat`, which always fires: the alert manager sends it to the watcher on Dev alone, every
minute, and neither the mail nor Discord ever sees it
([0192](../docs/adr/0192-watch-production-from-outside-with-gatus-on-devs-k3s.md)). Cockpit's Alerts
list the rules under Custom.

| Check, after the first release                      | Expect                                                                                            |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `curl -sI https://api.opos.land/health`             | `200`, and `X-Opos-Commit` the released commit                                                    |
| the portal, the panel and the admin application     | a certificate of Let's Encrypt, and the application                                               |
| a request with a forged `X-Forwarded-For`           | the rate limit counts the request's own address                                                   |
| `kubectl drain` of one node                         | every host keeps answering                                                                        |
| a sign-up on the portal                             | the confirmation mail arrives, SPF and DKIM passing                                               |
| a mail to any address of `opos.land`                | each operator receives it                                                                         |
| an uploaded image and a variant of it               | both answer                                                                                       |
| the `backup` CronJob after six hours                | a new `.dump.age` in the bucket, and its copy on Dev's server                                     |
| the `backup-files` CronJob after a day              | a new `-files.tar.age` in the bucket, and its copy on Dev's server                                |
| Cockpit's dashboards                                | OPOS home and OPOS pods' logs, and a test alert at the operators' address                         |
| Cockpit's alerts                                    | the rules of `modules/cockpit/rules` under Custom, none firing but `Heartbeat`, which always does |
| each metric a rule reads, in Grafana's Explore      | a series of its job in the metrics source                                                         |
| silence Heartbeat in Cockpit's Grafana              | a Discord alert from Gatus within 10 minutes, resolved once the silence ends                      |
| scale the Deployment `watch` of `watch` on Dev to 0 | production mails "The outside watcher on Dev does not answer" within about 10 minutes             |

- **A release** is CI's ([0120](../docs/adr/0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md)).
  The `release-production` workflow, started by hand on `main`, releases the head again, or, given
  an earlier released commit, rolls back to it without building. Its run marks the release anew,
  so Argo CD syncs again a commit whose sync failed, once what refused it is applied. A commit released before
  2026-12-05 names Argo CD's `default` project, which admits nothing: Argo CD refuses its sync and
  production keeps the release it runs.
- **A change of the add-ons or of a setting** is an operator's apply of `cluster-addons` or
  `cluster-config`; the workloads read a changed setting at their next rollout.
- **A new kind in `k8s`** goes into the project of a release,
  `modules/cluster-config/projects/opos.yaml`, in the same change; an operator applies
  `cluster-config` before the release that uses it, or Argo CD refuses that release's sync
  ([0151](../docs/adr/0151-confine-what-argo-cd-applies-to-a-project-of-each-application.md)),
  and the release is run again by hand after the apply.
- **Admins.** The account signs up on the portal with an email address and a password, confirms
  it and turns two-factor authentication on in its settings; then an operator runs
  `mise run deploy:admin:grant production <email>`. It runs `pnpm db:admin:grant` in a Job made
  from the pod of the last release's database steps, prints its log and deletes it.
  `deploy:admin:revoke` takes the role away the same way.

## The error tracker

Each environment runs Bugsink, the `errors` workload of [k8s/base/errors.yaml](k8s/base/errors.yaml):
the API sends it its own unexpected errors and forwards the frontends', and after each sync the
`sourcemaps` Job uploads the source maps the web images hold beside what they serve
([0193](../docs/adr/0193-track-errors-with-bugsink-in-the-cluster.md),
[0196](../docs/adr/0196-upload-the-frontends-source-maps-from-inside-the-cluster.md)). One pod
keeps its SQLite database on a 5 GiB volume, block storage in production and the node's disk on
Dev, which Argo CD never deletes and which has no backup; it keeps events, the issues left without
one and the maps 14 days. No host routes to it, and only the API and the Job reach it.

- **Its setup** runs at every start of the pod, from `k8s/base/errors/provision.py`: one account,
  the operators' address, whose password is the secret `errors-admin-password`; the projects
  `api`, `portal`, `panel` and `admin`, whose key is `errors-key`; a token that may only upload maps,
  `errors-upload-token`, and one that may only read issues, events and projects,
  `errors-read-token`; and in production the Discord alert of each project, to the channel of
  `alert-discord-webhook`. A new issue alerts of the API alone, as anyone can open one in a
  frontend's project through the tunnel; read those with `mise run errors`. Anything else, made by
  hand in its web view, goes at the next start.
  Rotate a value by raising its number in `env.yaml` and applying `secrets`; the pod takes it at
  its next rollout.
- **Before the first release that holds it**, in each environment: apply `secrets`, which makes its
  five values; have an administrator apply `shared`, which lets External Secrets read them; and
  apply `cluster-config`, whose project of a release admits its ConfigMap and its volume.
- **Its issues** are read through the cluster's API alone, under the operator's own key:
  `mise run errors <environment>` lists the open ones, `issue <id>` shows one and `events <id>` its
  latest event with the release and the source's frames, with the token that may only read and
  prints nothing secret. **Its web view**: `mise run tool:errors <environment>` prints the
  password of its account, the operators' address, and opens it through a port-forward on
  `http://localhost:8000`, where the links of its alerts open.
- **A new version of Bugsink** changes the image's digest in `k8s/base/errors.yaml`; run
  `mise run infra:images`, which sets the new image up twice and checks which projects alert, sends
  it an error, uploads the portal's maps to it, reads the issue back and keeps it 14 days, and
  checks that `k8s/base/errors/start.sh` still starts it as its image does.

| Check, after the first release with it                   | Expect                                                                                      |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| the log of the `provision` container of the `errors` pod | `provision: 4 projects, 2 tokens, Discord on` (`off` on Dev)                                |
| the `sourcemaps` Job                                     | succeeded, each frontend's maps uploaded                                                    |
| `curl` to `errors:8000` from a pod other than the API    | no answer                                                                                   |
| an error thrown in the panel's console on a bundle frame | an issue of `panel` with the release and the source's frames                                |
| an unexpected error of the API                           | an issue of `api` under its route, with the release                                         |
| a new issue                                              | a mail at the operators' address (Mailpit on Dev), and in production in the Discord channel |

## The repository on GitHub

The merge methods the repository allows, with the messages of their commits, and the rulesets of
its branches and tags are files in [.github](../.github), which an administrator of the repository
applies; OpenTofu does not hold them. The merge methods and their messages, with every other
setting left as it is:
`gh api --method PATCH repos/opos-land/opos --input .github/repository.json`. A release's merge
commit then carries its pull request's notes, which the release on GitHub carries below its list of pull requests
([0175](../docs/adr/0175-carry-the-release-pull-requests-notes-into-its-merge-commit-and-release.md)). A new ruleset:
`gh api --method POST repos/opos-land/opos/rulesets --input .github/rulesets/<name>.json`; a
changed one replaces the ruleset of its name, whose id
`gh api repos/opos-land/opos/rulesets --jq '.[] | "\(.id) \(.name)"'` lists:
`gh api --method PUT repos/opos-land/opos/rulesets/<id> --input .github/rulesets/<name>.json`.

Only collaborators open pull requests
([0205](../docs/adr/0205-take-issues-from-everyone-and-code-from-the-team-alone.md)):
`gh api repos/opos-land/opos --jq .pull_request_creation_policy` answers `collaborators_only`.

Private vulnerability reporting, the first channel of [SECURITY.md](../SECURITY.md), is turned on
the same way:
`gh api --method PUT repos/opos-land/opos/private-vulnerability-reporting`; `security@opos.land`,
its second, reaches the operators as every address of the zone does, through the `dns` unit's
Email Routing
([0198](../docs/adr/0198-route-every-address-of-opos-land-to-the-operators-through-an-email-worker.md)).

## Secrets

Every value is one secret in the project's Secret Manager. `env.yaml` names them:

```yaml
secrets:
  # Issued by a third party; you enter the value
  entered:
    - cluster-kubeconfig
  # Generated by OpenTofu, never in the state; raising the number replaces the value
  generated:
    turbo-signature-key: 1
```

- **Add a secret:** add its name, then `mise run deploy:apply dev secrets`. Enter the value of an
  entered one with `mise run deploy:secret:set dev <name>`.
- **Allow a workload to read a new secret:** add its root name to
  `external_secrets.workload_secret_names` in the environment's `env.yaml`. Have an administrator
  review and apply that environment's `shared` plan before releasing the manifest that reads it.
  The apply then checks what External Secrets may read, as `deploy:secret:check` does.
- **Rotate an entered secret:** issue a new value where it comes from, enter it with
  `mise run deploy:secret:set dev <name>`, apply, then revoke the old value.
- **The Stripe sandbox of CI:** Stripe makes a sandbox and its keys in its Dashboard alone. Make a
  sandbox with Poland as its country and card and BLIK turned on, and in it a restricted key with
  write on Checkout Sessions and PaymentIntents and read on Charges and Balance, the Stripe
  module's own. Apply the `secrets` unit if the secret is not made yet
  (`mise run deploy:apply dev secrets`), enter the key with
  `mise run deploy:secret:set dev stripe-sandbox-key`, then apply the `github` unit, which writes
  it into the environment `stripe-sandbox` of the weekly check
  (`.github/workflows/stripe-sandbox.yml`). Rotate it as any entered secret.
- **Rotate a generated secret:** raise its number, then apply.

An apply carries a new value to GitHub's secrets; a cluster's workloads read theirs through
External Secrets, and take a new value at their next rollout. The SMTP key and the bucket's key are made by the shared unit: raise
`mail.smtp_key_version` or `files.key_version` and have an administrator apply `shared`, then
apply the rest. The API's Supabase key is made by the
`supabase` unit ([SUPABASE.md](SUPABASE.md#changes)).

Every API key the shared unit makes expires a year after it is made: the organisation's security
settings cap a key's life at 365 days, and Scaleway gives each key that expiry unasked. OpenTofu
leaves the expiry alone, so a key is replaced only when its version rises. Rotate each key before
its year ends by raising its `key_version` in `env.yaml`, as above; `scw iam api-key list` names
each key's expiry.

## Images

[docker/Dockerfile](docker/Dockerfile) builds every image from the repository root, and the
manifests of [k8s](k8s) put them together into a deployment. Run
`mise run infra:images` after a change to `docker/`, to the dependencies or to the packages of the
workspace. `docker/supabase-ca.crt` is Supabase's root CA, which every database connection verifies
against; it expires in April 2031. The Content-Security-Policy is checked in a browser, by the smoke test of a deployment.

## State

Each unit's state is `<unit>/tofu.tfstate` in the bucket `<project>-tofu-state`, encrypted with a
key derived from the secret `tofu-state-passphrase`.

- **Damaged state:** the bucket keeps every earlier version; restore the last good one.
- **Passphrase:** never delete it; losing it loses every state. Only an administrator of the
  organisation changes it.
- **Copy outside Scaleway:** after an apply or a new value of a secret, unlock Bitwarden,
  `export BW_SESSION="$(bw unlock --raw)"`, and run `mise run deploy:recovery:copy <environment>`.
  The item `<project> recovery copy` holds the passphrase and the secrets as hidden fields and the
  five newest copies of the states as attachments. Without `--collection`, the command requires a
  personal vault destination. To create a shared copy, pass `--collection <id>` for a collection
  only the environment's operators can read. To update it, pass `--collection <id> --item <id>`
  on every run. Obtain the item ID from the verified recovery note and use Bitwarden's Admin
  Console, or ask an organisation administrator, to confirm it belongs only to that collection.
  The CLI can omit collections the signed-in account cannot see. `--folder <name or id>` puts
  the item in a folder of your vault
  ([0148](../docs/adr/0148-keep-a-copy-of-each-environments-state-and-secrets-in-bitwarden.md)).
- **Restoring from the copy:** an attachment holds each state under its key in `states`, as the
  bucket held it; `jq -j '.states["<key>"]' <file> > tofu.tfstate` writes one back, to upload at
  that key. Into a new project, make the secret `tofu-state-passphrase` with the field's value as
  its first version before `deploy:bootstrap`, which keeps a passphrase that has one; the entered
  secrets go back with `deploy:secret:set`, and the generated ones come back with their states.
- **New passphrase:** add a revision to the secret. In `root.hcl`, add a key provider for it and
  keep the old one as its `fallback`; apply every unit, then drop the old one
  ([0035](../docs/adr/0035-describe-the-infrastructure-in-opentofu-units-run-by-terragrunt.md)).
