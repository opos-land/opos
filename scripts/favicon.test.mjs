// Every application shows the same icon in the browser's tab and on a phone's home screen: the
// opossum of the logo, as the designer drew it (docs/PRODUCT.md, 8. Design and public image).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const APPS = ['panel', 'portal', 'admin']
const ICONS = ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png']

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url))

describe('the favicon', () => {
  it('is named by the document of every application', () => {
    for (const app of APPS) {
      const html = read(`apps/${app}/index.html`).toString('utf8')
      // The icon a browser takes where it draws no SVG; sized so that one that does takes the SVG
      assert.match(html, /<link rel="icon" href="\/favicon\.ico" sizes="32x32" \/>/, app)
      assert.match(html, /<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml" \/>/, app)
      assert.match(html, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png" \/>/, app)
    }
  })

  it('is the same file in every application', () => {
    for (const icon of ICONS) {
      const [panel, ...others] = APPS.map((app) => read(`apps/${app}/public/${icon}`))
      others.forEach((other, i) => assert.ok(panel.equals(other), `${APPS[i + 1]}: ${icon}`))
    }
  })

  it('draws the opossum the panel draws beside the logo', () => {
    const drawings = (text) => [...text.matchAll(/\sd="([^"]+)"/g)].map((match) => match[1])
    const svg = read('apps/panel/public/favicon.svg').toString('utf8')
    // The solid opossum, then the hollow one the designer draws for a dark ground
    const mark = ['logo-mark.svg', 'logo-mark-white.svg'].flatMap((file) =>
      drawings(read(`apps/panel/src/shared/ui/${file}`).toString('utf8')),
    )
    assert.equal(mark.length, 2)
    assert.deepEqual(drawings(svg), mark)
  })

  it('shows the hollow opossum where the browser prefers the dark, and the solid one elsewhere', () => {
    const svg = read('apps/panel/public/favicon.svg').toString('utf8')
    const [solid, hollow] = [...svg.matchAll(/<path class="(\w+)"/g)].map((match) => match[1])
    const [light, dark] = svg.split('@media (prefers-color-scheme: dark)')
    assert.ok(solid && hollow && dark)
    assert.match(light, new RegExp(`\\.${hollow} \\{ display: none \\}`))
    assert.match(dark, new RegExp(`\\.${solid} \\{ display: none \\}`))
    assert.match(dark, new RegExp(`\\.${hollow} \\{ display: inline \\}`))
  })
})

describe('the logo', () => {
  // The applications share no UI package: the portal holds a copy of the panel's drawings.
  it('is the same drawing in the panel and the portal', () => {
    for (const file of ['logo.svg', 'logo-white.svg']) {
      const panel = read(`apps/panel/src/shared/ui/${file}`)
      assert.ok(panel.equals(read(`apps/portal/src/shared/ui/${file}`)), file)
    }
  })
})
