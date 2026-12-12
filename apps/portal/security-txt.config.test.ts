// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build, resolveConfig, type Rolldown } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { securityTxt, securityTxtFile } from './security-txt.config.ts'

const builtAt = new Date('2026-12-12T10:30:15.250Z')

/** The values of a field of security.txt, in the order the file gives them. */
function field(text: string, name: string) {
  return text
    .split('\n')
    .filter((line) => line.startsWith(`${name}: `))
    .map((line) => line.slice(name.length + 2))
}

describe('securityTxt', () => {
  it('names the private reporting first, then the mail, the languages and the policy', () => {
    const text = securityTxt(builtAt)
    expect(field(text, 'Contact')).toEqual([
      'https://github.com/opos-land/opos/security/advisories/new',
      'mailto:security@opos.land',
    ])
    expect(field(text, 'Preferred-Languages')).toEqual(['en, pl'])
    expect(field(text, 'Policy')).toEqual(['https://github.com/opos-land/opos/security/policy'])
    expect(text.endsWith('\n')).toBe(true)
  })

  it('expires 364 days after the build, to the whole second', () => {
    expect(field(securityTxt(builtAt), 'Expires')).toEqual(['2027-12-11T10:30:15Z'])
  })

  it('names no contact SECURITY.md does not', async () => {
    const policy = await readFile(join(import.meta.dirname, '../../SECURITY.md'), 'utf8')
    for (const contact of field(securityTxt(builtAt), 'Contact')) {
      expect(policy).toContain(contact)
    }
  })
})

describe('securityTxtFile', () => {
  let root: string

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'portal-security-txt-'))
    await writeFile(join(root, 'index.html'), '<!doctype html><title>portal</title>')
    await writeFile(join(root, 'server.js'), 'export const server = true\n')
  })

  afterAll(() => rm(root, { recursive: true, force: true }))

  async function builtFiles(ssr: string | false) {
    const result = await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [securityTxtFile(() => builtAt)],
      build: { write: false, ssr },
    })
    const outputs = (Array.isArray(result) ? result : [result]) as Rolldown.RolldownOutput[]
    return outputs.flatMap((output) => output.output)
  }

  it('puts the file under .well-known in the build of the pages', async () => {
    const file = (await builtFiles(false)).find(
      ({ fileName }) => fileName === '.well-known/security.txt',
    )
    expect(file?.type).toBe('asset')
    const source = file?.type === 'asset' ? file.source : ''
    expect(typeof source === 'string' ? source : new TextDecoder().decode(source)).toBe(
      securityTxt(builtAt),
    )
  })

  it('leaves it out of the build of the server beside the portal', async () => {
    const files = await builtFiles('server.js')
    expect(files.some((file) => file.type === 'chunk' && file.isEntry)).toBe(true)
    expect(files.filter(({ type }) => type === 'asset')).toEqual([])
  })
})

describe("the portal's build", () => {
  async function plugins(ssr?: string) {
    const config = await resolveConfig(
      { root: import.meta.dirname, logLevel: 'silent', build: { ssr } },
      'build',
    )
    return config.plugins.map(({ name }) => name)
  }

  it('writes security.txt into the pages', async () => {
    expect(await plugins()).toContain('opos:security-txt')
  })

  it('leaves it out of the server beside the portal', async () => {
    expect(await plugins('src/server/main.ts')).not.toContain('opos:security-txt')
  })
})
