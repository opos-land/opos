// The tag of a release of production on GitHub, which CI's release job makes once production runs
// the commit (docs/adr/0123-name-each-release-of-production-with-a-tag-of-its-day.md): the day in
// UTC, 2026.12.05, and from the second release of a day on, its number, 2026.12.05.2. Reads tags
// from stdin, one a line.
//
//   git tag --list | node scripts/release-tag.mjs next                     the tag of a new release
//   git tag --list --points-at <sha> | node scripts/release-tag.mjs earlier  the commit's release, if any
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const TAG = /^(\d{4}\.\d{2}\.\d{2})(?:\.([1-9]\d*))?$/

/** The day and the number of a release's tag; undefined for a tag that names no release. */
function parse(tag) {
  const match = TAG.exec(tag)
  return match ? { day: match[1], number: Number(match[2] ?? 1) } : undefined
}

/** The tag of a release made at `now`, after the releases `tags` name. */
export function nextTag(tags, now) {
  const day = now.toISOString().slice(0, 10).replaceAll('-', '.')
  const numbers = tags.map(parse).filter((release) => release?.day === day)
  if (numbers.length === 0) return day
  return `${day}.${Math.max(...numbers.map((release) => release.number)) + 1}`
}

/** The latest release among the tags of a commit; undefined when none names one. */
export function releasedAs(tags) {
  const releases = tags
    .map((tag) => ({ tag, release: parse(tag) }))
    .filter(({ release }) => release)
    .sort(
      (a, b) => a.release.day.localeCompare(b.release.day) || a.release.number - b.release.number,
    )
  return releases.at(-1)?.tag
}

/** Prints what `command` asks of the tags of `input`; 1 with the reason for an unknown command. */
export function main([command], input, now, out = console.log, error = console.error) {
  const tags = input
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  if (command === 'next') {
    out(nextTag(tags, now))
    return 0
  }
  if (command === 'earlier') {
    const tag = releasedAs(tags)
    if (tag) out(tag)
    return 0
  }
  error(`Usage: node scripts/release-tag.mjs next|earlier, with tags on stdin`)
  return 1
}

/* node:coverage ignore next 3 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2), readFileSync(0, 'utf8'), new Date())
}
