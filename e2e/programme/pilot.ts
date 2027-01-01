import { readFile } from 'node:fs/promises'
import { expect, type Locator, type Page } from '@playwright/test'

const url = new URL(
  '../../docs/briefs/0004-programme-across-convention-scales/prototype/index.html?lang=en',
  import.meta.url,
)
export const conventions = [
  { id: 'df', name: 'Dni Fantastyki' },
  { id: 'small', name: 'Nordcon' },
  { id: 'medium', name: 'Fantasmagoria' },
  { id: 'large', name: 'Pyrkon' },
  { id: 'active', name: 'Bazyliszek' },
  { id: 'phased', name: 'Copernicon' },
  { id: 'delayed', name: '3k6' },
] as const
export const actors = [
  'guest',
  'attendee',
  'buyer',
  'child',
  'self',
  'manual',
  'candidate',
  'read',
  'write',
  'door',
  'player',
  'other',
  'tenant',
  'tickets',
  'rival',
  'head',
  'peer',
  'help',
  'delegate',
  'partner',
  'admin',
] as const
export type Actor = (typeof actors)[number]
type Convention = (typeof conventions)[number]
export function step(
  actor: Actor,
  screen: string,
  instruction: string,
  run: (ui: Pilot) => Promise<void>,
) {
  return { actor, screen, instruction, run }
}
type Task = ReturnType<typeof step>
export interface Journey {
  id: `UC-${number}`
  title: string
  stage: 1 | 2 | 3 | 4 | 5
  rule?: 'active' | 'phased' | 'delayed'
  steps: Task[]
}

// The rehearsal changes identities inside one local sample. Application tests use separate sessions.
export class Pilot {
  private current?: Task
  private stage = 5
  readonly full: boolean
  private readonly errors: string[] = []
  constructor(
    readonly page: Page,
    private readonly mobile: boolean,
    private readonly convention: Convention,
    mode: 'full' | 'guided' = 'full',
  ) {
    this.full = mode === 'full'
    page.on('pageerror', (e) => this.errors.push(e.message))
    page.on('console', (message) => {
      if (message.type() === 'error') this.errors.push(message.text())
    })
  }
  field(id: string) {
    return this.page.locator('#' + id)
  }
  private area(id?: string) {
    return id ? this.field(id) : this.page.locator('main')
  }
  async load() {
    await this.page.goto(url.href)
    await this.visible('role-tools')
    const picker = this.field('model')
    await this.expand(picker)
    await picker.selectOption(this.convention.id)
    await expect(picker).toHaveValue(this.convention.id)
    await expect(this.page.locator('.hub-banner')).toContainText(this.convention.name)
  }
  async atStage(stage: number) {
    this.stage = stage
    await this.select('stage', stage)
  }
  async start(journey: Journey) {
    await this.load()
    if (this.full) {
      await this.field('stage').selectOption('5')
      await this.as(journey.steps[0]!.actor)
    } else {
      await this.open('guide')
      this.stage = journey.stage
      await this.press(this.field('case-' + Number(journey.id.slice(3))))
      await this.visible('step-count')
    }
  }
  async enter(task: Task, index: number, rule?: Journey['rule']) {
    this.current = task
    if (this.full) {
      await this.resume()
      if (rule && index === 0) await this.select('practice-rule', rule)
    } else {
      if (index > 0) await this.press(this.field('step-next'))
      await expect(this.field('step-count')).toHaveAttribute('data-step', String(index + 1))
      await expect(this.page.locator('.hub-step > strong').last()).toHaveText(task.instruction)
    }
    await this.page.waitForURL((u) => u.hash === '#/pilot/' + task.screen)
    await expect(this.field('actor')).toHaveValue(task.actor)
    await this.checkContext()
    if (rule) {
      await expect(this.field('practice-rule')).toHaveValue(rule)
      if (!this.full) await this.disabled('practice-rule')
    }
  }
  async resume() {
    if (!this.current) throw Error('Missing rehearsal step')
    if (this.full) {
      if ((await this.field('actor').inputValue()) !== this.current.actor)
        await this.as(this.current.actor)
      await this.open(this.current.screen)
    } else if (await this.field('step-return').isVisible()) {
      await this.press(this.field('step-return'))
      await this.absent('step-return')
    }
  }
  async finish(journey: Journey) {
    if (!this.full) await this.press(this.field('finish'))
    await this.absent('step-count')
    if (journey.rule) await expect(this.field('practice-rule')).toBeEnabled()
    await this.open('home')
    await this.visible('role-tools')
    await this.open('guide')
    await this.visible('case-' + Number(journey.id.slice(3)))
    await this.checkContext()
  }
  async checkContext() {
    await expect(this.field('model')).toHaveValue(this.convention.id)
    await expect(this.field('stage')).toHaveValue(String(this.stage))
    expect(this.errors).toEqual([])
  }
  async open(screen: string) {
    if (new URL(this.page.url()).hash === '#/pilot/' + screen) return
    if (screen.startsWith('item/')) {
      await this.open('programme')
      await this.press(this.link(screen))
      await this.visible('item-detail')
    } else {
      const link = this.field('go-' + screen)
      if (this.mobile && (await link.locator('xpath=ancestor::*[@id="role-tools"]').count())) {
        await this.field('panel-toggle').tap()
        await this.visible('nav-close')
      }
      await this.press(link)
      await this.page.locator('[data-screen="pilot-' + screen + '"]').waitFor()
    }
    await this.page.waitForURL((u) => u.hash === '#/pilot/' + screen)
    await this.afterAction()
  }
  private link(screen: string) {
    return this.page.locator('a[href="#/pilot/' + screen + '"]')
  }
  private async expand(el: Locator) {
    for (const parent of await el.locator('xpath=ancestor::details[not(@open)]').all()) {
      await parent.locator(':scope > summary').click()
    }
  }
  private async press(el: Locator) {
    await this.expand(el)
    if (this.mobile) await el.tap()
    else await el.click()
  }
  private async afterAction() {
    const state = await this.page.locator('main').evaluate((el) => ({
      model: el.querySelector<HTMLSelectElement>('#model')?.value,
      stage: el.querySelector<HTMLSelectElement>('#stage')?.value,
      overflow: el.scrollWidth - el.clientWidth,
      pilot: location.hash.startsWith('#/pilot/'),
    }))
    expect(state).toMatchObject({
      model: this.convention.id,
      stage: String(this.stage),
      pilot: true,
    })
    expect(state.overflow).toBeLessThanOrEqual(5)
    expect(this.errors).toEqual([])
  }
  get usesPartnerFeed() {
    return this.convention.id === 'large'
  }
  async click(id: string) {
    // The partner feed needs a one-release exception, including for cancellations.
    const partner = this.usesPartnerFeed
    if (
      partner &&
      ['urgent', 'publish-all', 'free-publish', 'cancel-item', 'cancel-repeat'].includes(id)
    ) {
      if (id === 'cancel-item') await this.absent(id)
      else await this.disabled(id)
      await expect(this.field('source-override')).not.toBeChecked()
      await this.click('source-override')
      await expect(this.field(id)).toBeEnabled()
    }
    await this.press(this.field(id))
    if (['venue-issue', 'item-issue', 'review-issue'].includes(id))
      await this.page.locator('[data-screen="pilot-issues"]').waitFor()
    if (id.startsWith('agenda-') && id !== 'agenda-calendar') await this.visible('item-detail')
    const notice = this.field('pilot-status')
    if ((await notice.isVisible()) && (await notice.innerText()))
      await this.onScreen('pilot-status')
    if (id === 'issue-send' && (await this.field('issue-receipt').isVisible()))
      await this.onScreen('issue-receipt')
    await this.afterAction()
    if (
      partner &&
      ['urgent', 'publish-all', 'free-publish', 'confirm-cancel', 'end-repeat'].includes(id)
    ) {
      if (id === 'free-publish') {
        await this.absent('source-override')
        await this.open('release')
      }
      await expect(this.field('source-override')).not.toBeChecked()
    }
  }
  async onScreen(id: string) {
    const el = this.field(id)
    await expect(el).toBeVisible()
    await expect
      .poll(
        () =>
          el.evaluate((e) => {
            const r = e.getBoundingClientRect()
            return (
              r.top >= 0 &&
              r.left >= 0 &&
              r.right <= innerWidth + 1 &&
              r.bottom <= innerHeight + 1 &&
              e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
            )
          }),
        { message: 'Unobscured outcome: ' + id },
      )
      .toBe(true)
  }
  async select(id: string, value: string | number) {
    const el = this.field(id)
    await this.expand(el)
    await el.selectOption(String(value))
    await this.afterAction()
  }
  async fill(id: string, value: string) {
    const el = this.field(id)
    await this.expand(el)
    await el.fill(value)
    await this.afterAction()
  }
  async as(actor: Actor) {
    await this.select('actor', actor)
    await expect(this.field('actor')).toHaveValue(actor)
  }
  async enabled(id: string) {
    return (await this.field(id).isVisible()) && (await this.field(id).isEnabled())
  }
  check(value: boolean, reason: string) {
    expect(value, reason).toBe(true)
  }
  async visible(id: string) {
    await expect(this.field(id)).toBeVisible()
  }
  async absent(id: string) {
    await expect(this.field(id)).toHaveCount(0)
  }
  async disabled(id: string) {
    await this.visible(id)
    await expect(this.field(id)).toBeDisabled()
  }
  text(id?: string) {
    return this.area(id).innerText()
  }
  async contains(text: string, id?: string) {
    await expect(this.area(id)).toContainText(text, { useInnerText: true })
  }
  async excludes(text: string, id?: string) {
    await expect(this.area(id)).not.toContainText(text, { useInnerText: true })
  }
  async total(id: string, value: number | string) {
    await expect(this.page.locator('[data-total="' + id + '"]').first()).toHaveText(String(value))
  }
  async move(room = 'C') {
    await this.select('room', room)
    await this.click('save-move')
    await this.visible('discard')
  }
  async addSpeaker(name: string, email: string) {
    await this.fill('manual-name', name)
    if (email) await this.fill('manual-contact', email)
    await this.press(this.page.locator('form:has(#manual-name) button[type=submit]').first())
    await this.afterAction()
    await this.contains(name)
  }
  async download(id: string) {
    const [file] = await Promise.all([this.page.waitForEvent('download'), this.click(id)])
    return readFile(await file.path(), 'utf8')
  }
  async expectOnlyMove() {
    const changes = (await this.text()).split('Published changes').at(-1)?.split('Distribution')[0]
    expect(changes).toContain('W-17')
    expect(changes).not.toContain('ON-01')
  }
  async expectItemLinks(code: string, count: number) {
    await expect(this.link('item/' + code)).toHaveCount(count)
  }
  async expectGuarantee() {
    await expect(
      this.field('item-detail').getByText('Guaranteed until 13:50', { exact: true }),
    ).toBeVisible()
  }
  async expectDeadline(id: string, time: string) {
    await expect(this.page.locator('.hub-line').filter({ has: this.field(id) })).toContainText(time)
  }
}
