#!/usr/bin/env node
// Lists what the `shared/ui` of the panel, the portal and the admin application exports, file by
// file, for the opos-ui skill to load as its context: the components and compositions a screen
// takes before it writes markup of its own. Run from the root of the repository.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const APPS = ['panel', 'portal', 'admin']

/** The public names a module exports: its exported declarations and export lists, types aside. */
export function exportsOf(text) {
  const names = []
  for (const match of text.matchAll(
    /^export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)|^export\s*\{([^}]*)\}/gm,
  )) {
    if (match[1]) {
      names.push(match[1])
      continue
    }
    for (const part of match[2].split(',')) {
      const entry = part.trim()
      if (entry === '' || entry.startsWith('type ')) continue
      names.push(entry.split(/\s+as\s+/).pop())
    }
  }
  return names
}

/** Each application, then each of its `shared/ui` modules with the names it exports. */
export function listing(root) {
  return APPS.flatMap((app) => {
    const ui = join(root, 'apps', app, 'src/shared/ui')
    const modules = readdirSync(ui)
      .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
      .sort()
      .map((name) => [name, exportsOf(readFileSync(join(ui, name), 'utf8'))])
      .filter(([, names]) => names.length > 0)
      .map(([name, names]) => `  ${name}: ${names.join(', ')}`)
    return [app, ...modules]
  }).join('\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(`${listing(process.cwd())}\n`)
}
