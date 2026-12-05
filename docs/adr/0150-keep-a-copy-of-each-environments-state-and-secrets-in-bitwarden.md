# 0150. Keep a copy of each environment's state and secrets in Bitwarden

- Status: Accepted
- Date: 2026-12-04

## Context

Each environment's OpenTofu state lies in the bucket `<project>-tofu-state`, encrypted with a key
derived from the secret `tofu-state-passphrase` of the same project
([0035](0035-describe-the-infrastructure-in-opentofu-units-run-by-terragrunt.md)). The bucket keeps
every earlier version of a state, which undoes a bad write, but every version, the passphrase and
the secrets a person entered lie in one project of one Scaleway account. A deleted project or
bucket, a compromised operator key or a locked account would take all of them at once: the units
would have to be imported back object by object, and the secrets issued by third parties, such as
the identity that opens production's backups, issued again where that is possible at all.
Production's backups already keep their key outside Scaleway, in the operators' password manager
([0114](0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md)); the state and its
passphrase had no such copy.

## Decision

- `pnpm deploy:recovery:copy <environment>` copies, under the operator's own key, into one item of
  the operators' Bitwarden, a secure note named `<project> recovery copy`:
  - as hidden fields, `tofu-state-passphrase` and every secret the `secrets` block of `env.yaml`
    names, entered and generated, at their current version;
  - as an attachment, every unit's state as the bucket holds it, still encrypted with the
    passphrase, in one JSON file named after the bucket and the time of the copy.
- The item is found by its name and written whole each time; Bitwarden keeps the earlier values of
  its hidden fields in its history. The five newest attachments stay, the older ones go.
- The keys the shared unit makes, which reach Scaleway alone and are made anew by raising their
  version, are not copied.
- The operator runs it after an apply or a new value of a secret. It never prompts: Bitwarden is
  unlocked beforehand, its session in `BW_SESSION`, and a locked vault stops the command before it
  reads anything.
- No secret is an argument of a process: the item reaches `bw` on its input, and the operator's key
  reaches `curl`, which signs the requests to the bucket, the same way.

## Alternatives

- **Versioning alone.** Undoes a bad write, not the loss of the bucket, the project or the account.
- **A second bucket, in another project or region.** Still the same Scaleway account, and still no
  copy of the passphrase outside it.
- **Dev's server, beside the copies of production's backups.** It would hold the passphrase that
  opens production's state, which holds production's generated secrets; Dev's server holds no key
  that opens production's data.
- **The states as OpenTofu prints them, `tofu state pull`.** Decrypted, they would lie in clear on
  the operator's disk while attached, and each unit would need an init.
- **An item per secret.** A restore would gather a dozen items; one item per environment is one
  place to restore from and one place whose sharing to set.
- **A job that copies on a schedule.** Bitwarden's CLI would need a session of its own in the
  cluster or in CI, a credential that opens the very vault meant to stand outside both.

## Consequences

- A lost bucket, project or account leaves the newest copy in Bitwarden: the states and every
  secret entered or generated, enough to rebuild the environment into a new project
  ([infra/README.md](../../infra/README.md#state)).
- The copy is as fresh as the operator's last run: an apply between two runs is missing from it.
- Whoever opens the item opens every secret of the environment: it belongs in a collection that
  only the environment's operators reach. An item made without `--collection` lies in the personal
  vault of the operator who ran it, until they move it.
- Attachments need Bitwarden Premium or an organisation.
- mise installs `bw` like the other tools of the deploy commands: the open-source build of
  Bitwarden's own releases, by its checksum. It sits beside the operator's own client and shares
  its data, so the two are best kept at close versions.
