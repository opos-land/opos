// The tests of the scripts build git repositories of their own in temporary directories. A git
// hook exports GIT_DIR, GIT_WORK_TREE, GIT_INDEX_FILE and more to what it runs, and a git command
// that inherits them acts on the checkout the hook runs in rather than on the test's repository:
// it commits, moves branches and writes the shared config there. pnpm test:scripts loads this
// module first in every test process (--import), so neither a test nor what it starts sees them.

/** Deletes from `env` every variable of git, through which a git command would find another repository. */
export function forgetGit(env) {
  for (const name of Object.keys(env)) if (name.startsWith('GIT_')) delete env[name]
}

forgetGit(process.env)
