import type { Plugin } from 'vite'

// Where a vulnerability in OPOS is reported, as SECURITY.md of the repository says, for whoever
// finds one on the portal and looks for the contact where RFC 9116 puts it.

/** The places a report goes, the preferred first. */
const CONTACTS = [
  'https://github.com/opos-land/opos/security/advisories/new',
  'mailto:security@opos.land',
]
const POLICY = 'https://github.com/opos-land/opos/security/policy'

/** Under a year, as RFC 9116 asks; every release builds the file anew. */
const VALID_FOR_DAYS = 364
const DAY = 24 * 60 * 60 * 1000

/** The text of `/.well-known/security.txt` for a build made at a moment. */
export function securityTxt(builtAt: Date): string {
  const expires = new Date(builtAt.getTime() + VALID_FOR_DAYS * DAY)
  return [
    ...CONTACTS.map((contact) => `Contact: ${contact}`),
    `Expires: ${expires.toISOString().replace(/\.\d+Z$/, 'Z')}`,
    'Preferred-Languages: en, pl',
    `Policy: ${POLICY}`,
    '',
  ].join('\n')
}

/**
 * Adds `/.well-known/security.txt` to the build of the portal's pages, which the web server in
 * front serves as a file of the build; the server beside the portal goes without it.
 */
export function securityTxtFile(now: () => Date = () => new Date()): Plugin {
  return {
    name: 'opos:security-txt',
    apply: (config, { command }) => command === 'build' && !config.build?.ssr,
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: '.well-known/security.txt',
        source: securityTxt(now()),
      })
    },
  }
}
