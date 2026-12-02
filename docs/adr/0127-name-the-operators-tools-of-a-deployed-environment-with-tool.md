# 0127. Name the operators' tools of a deployed environment with tool

- Status: Accepted
- Date: 2026-12-02

## Context

[0079](0079-name-the-root-commands-by-what-they-act-on.md) names a root command by what it acts
on, and gives `deploy` every command that acts on a deployed environment under the operator's own
identity. Production's Argo CD has no address of its own: its web view is reached by a
port-forward, with a kubeconfig fetched from Scaleway and the admin's password read from the
cluster, three commands an operator typed from `infra/README.md`. A command that does this acts on
a deployed environment and would be a `deploy` command, yet it deploys nothing: it opens a tool the
environment runs, and the `deploy` commands are, for the most part, the ones that change an
environment.

## Decision

- A root command's prefix names what it acts on:
  - none, `test`, `format`, `i18n` and `db`: the code of the applications and packages, and their
    database;
  - `local`: the applications running on a checkout, `local:start` in watch mode;
  - `stack`: the local stack of a checkout, its Supabase, bucket and image server;
  - `infra`: the code in `infra/`, on the machine it runs on, without a sign-in;
  - `deploy`: a deployed environment, under the operator's own identity, to sign in, change it or
    read what its deployment holds;
  - `tool`: a tool a deployed environment runs, opened for an operator under their own identity,
    changing nothing in the environment: `tool:argo`, Argo CD of an environment's cluster.
- A `tool` command signs in through the operator's profile of the deploy commands, so
  `deploy:login` is the one sign-in, and its mise task is hidden: it is an operator's, not an
  everyday command.
- The rest of 0079 stands: the parts of a name are joined by `:` alone, the more general first; a
  command has one name in its root script, its mise task, its script's file, the usage and hints
  its script prints and the documents; a task's description says what the command does and then
  its arguments, on one row of a 120-column terminal, and its `--help` says who may run it and what
  each flag does.

## Alternatives

- **`deploy:argo`.** Within 0079 as it stood, but it puts a command that changes nothing beside
  `deploy:apply` and `deploy:destroy`, and `deploy` would grow into everything an operator does on
  an environment.
- **The commands in `infra/README.md` alone.** No code, but each operator types three commands,
  looks up the cluster's id and region, and installs a kubeconfig into their own that points at
  production.

## Consequences

- [0079](0079-name-the-root-commands-by-what-they-act-on.md) is superseded; the names it gave stay.
- `tool:argo` runs `scripts/tool-argo.mjs`, tested like the other root scripts; kubectl comes from
  mise at the cluster's minor version, and CI installs it in no job.
- `tool:argo` prints the admin's password of Argo CD, so the agent's settings deny running it, as
  they deny `deploy:secret:get`.
