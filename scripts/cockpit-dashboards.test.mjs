// The dashboards the cockpit module writes into the OPOS folder of Cockpit's Grafana, beside the
// dozens Scaleway keeps there for products production does not use: the home lists only what
// production runs on (infra/README.md, Operating production).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const COCKPIT = 'infra/modules/cockpit'
const read = (path) => readFileSync(join(ROOT, path), 'utf8')
const main = read(`${COCKPIT}/main.tf`)

/** A template of the module rendered as templatefile would, with the variables given. */
const render = (file, vars = {}) =>
  JSON.parse(
    read(`${COCKPIT}/${file}`)
      .replace(/(?<!\$)\$\{(\w+)\}/g, (whole, name) => vars[name] ?? whole)
      .replaceAll('$${', '${'),
  )

const home = render('home.json')
const podsLogs = render('pods-logs.json.tftpl', { source: 'opos-production-pods' })

describe("the OPOS folder's dashboards", () => {
  it('render as JSON, each under a uid of its own', () => {
    assert.equal(home.uid, 'opos-home')
    assert.equal(podsLogs.uid, 'opos-pods-logs')
  })

  it('lie in the OPOS folder, written by OpenTofu alone', () => {
    for (const [resource, file] of [
      ['home', 'home.json'],
      ['pods_logs', 'pods-logs.json.tftpl'],
    ]) {
      const block = main.match(
        new RegExp(`resource "grafana_dashboard" "${resource}" \\{[\\s\\S]*?\\n\\}`),
      )
      assert.ok(block, `grafana_dashboard.${resource}`)
      assert.match(block[0], /folder += grafana_folder\.opos\.uid/)
      assert.match(block[0], new RegExp(`"\\$\\{path\\.module\\}/${file.replace('.', '\\.')}"`))
    }
    assert.equal(home.editable, false)
  })

  it("list each product production runs on by its tag, Scaleway's dashboards of it included", () => {
    const lists = home.panels.filter((panel) => panel.type === 'dashlist')
    assert.equal(lists.length, home.panels.length)
    assert.deepEqual(
      lists.map((panel) => panel.options.tags),
      [['opos'], ['kubernetes'], ['lb'], ['transactional-email'], ['secret-manager'], ['cockpit']],
    )
    for (const { options } of lists) {
      assert.equal(options.showSearch, true)
      assert.equal(options.query, '')
      assert.equal(options.keepTime, true)
    }
  })

  it("leave the home out of its own lists, and the pods' logs in the first", () => {
    const listed = home.panels.flatMap((panel) => panel.options.tags)
    assert.ok(!(home.tags ?? []).some((tag) => listed.includes(tag)))
    assert.ok(podsLogs.tags.includes('opos'))
  })

  it('stand side by side without overlapping, the width of the grid', () => {
    const cells = new Set()
    for (const { gridPos } of home.panels) {
      assert.ok(gridPos.x >= 0 && gridPos.x + gridPos.w <= 24)
      for (let x = gridPos.x; x < gridPos.x + gridPos.w; x++)
        for (let y = gridPos.y; y < gridPos.y + gridPos.h; y++) {
          assert.ok(!cells.has(`${x},${y}`), `two panels at ${x},${y}`)
          cells.add(`${x},${y}`)
        }
    }
  })
})
