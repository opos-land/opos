import { expect, test } from '@playwright/test'
import { journeys } from './journeys'
import { actors, conventions, Pilot, type Actor } from './pilot'

// Screen access is independent of permission to change individual records.
const restricted: Record<string, readonly Actor[]> = {
  agenda: actors.filter(
    (actor) => !['other', 'tenant', 'guest', 'manual', 'child'].includes(actor),
  ),
  editor: ['write', 'head', 'peer'],
  import: ['write', 'head'],
  release: ['write', 'head', 'peer'],
  settings: ['write', 'head', 'admin'],
  people: ['read', 'write', 'self', 'candidate', 'head', 'peer', 'manual'],
  seats: ['buyer', 'child', 'rival', 'write', 'player', 'head', 'delegate', 'help'],
  access: ['buyer', 'child', 'rival', 'help', 'delegate', 'tickets', 'attendee', 'head', 'write'],
  door: ['door'],
  allocation: ['write', 'player', 'rival', 'head'],
  copies: ['partner', 'write', 'head', 'door', 'guest', 'attendee'],
  practice: ['player', 'rival', 'head', 'write'],
}
const publicScreens = [
  'explore',
  'timetable',
  'directory',
  'venue',
  'programme',
  'reviews',
  'issues',
]
function allowed(screen: string) {
  if (screen.startsWith('item/') || publicScreens.includes(screen)) return actors
  const roles = restricted[screen]
  if (!roles) throw Error('Missing access expectation for ' + screen)
  return roles
}

for (const convention of conventions) {
  for (const mode of ['guided', 'full'] as const) {
    test(
      `${convention.name} / ${mode} / every role at every step`,
      { tag: ['@access', '@' + convention.id, '@' + mode] },
      async ({ page, isMobile }) => {
        test.setTimeout(120000)
        const pilot = new Pilot(page, isMobile, convention, mode)
        await pilot.load()
        const actualRoles = await pilot
          .field('actor')
          .locator('option')
          .evaluateAll((options) => options.map((o) => o.getAttribute('value')))
        expect(actualRoles.sort()).toEqual([...actors].sort())
        for (const journey of journeys) {
          await test.step(journey.id + ' ' + journey.title, async () => {
            const steps = journey.steps.map(({ actor, screen }) => ({
              actor,
              screen,
              allowed: allowed(screen),
            }))
            const stage = String(mode === 'guided' ? journey.stage : 5)
            const number = Number(journey.id.slice(3))
            // Batch role switches in the browser. Only use the rendered controls and public URLs.
            const checked = await page.evaluate(
              async ({ steps, stage, number, model, actors, guided }) => {
                const get = (id: string) => document.getElementById(id)
                const select = (id: string) => {
                  const el = get(id)
                  if (!(el instanceof HTMLSelectElement)) throw Error('Missing selector ' + id)
                  return el
                }
                const navigate = async (screen: string, id?: string) => {
                  const target = '#/pilot/' + screen
                  const done =
                    location.hash === target
                      ? Promise.resolve()
                      : new Promise<void>((resolve) => {
                          window.addEventListener('hashchange', () => resolve(), { once: true })
                        })
                  if (id) {
                    const action = get(id)
                    if (!action) throw Error('Missing navigation ' + id)
                    action.click()
                  } else location.hash = target
                  if (location.hash !== target) throw Error('Expected ' + target + ' from ' + id)
                  await done
                }
                if (guided) await navigate('guide', 'go-guide')
                let count = 0
                for (const [index, step] of steps.entries()) {
                  if (guided) {
                    await navigate(step.screen, index === 0 ? 'case-' + number : 'step-next')
                    if (select('actor').value !== step.actor)
                      throw Error('Wrong assigned persona for ' + step.screen)
                  } else await navigate(step.screen)
                  for (const actor of actors) {
                    const picker = select('actor')
                    picker.value = actor
                    picker.dispatchEvent(new Event('change', { bubbles: true }))
                    const main = document.querySelector('main')
                    const context = actor + ' / ' + step.screen
                    if (
                      !main?.querySelector('h1')?.textContent ||
                      get('enable-stage') ||
                      select('actor').value !== actor ||
                      select('model').value !== model ||
                      select('stage').value !== stage ||
                      location.hash !== '#/pilot/' + step.screen
                    )
                      throw Error('Unexpected context ' + context)
                    if (guided && get('step-count')?.dataset.step !== String(index + 1))
                      throw Error('Step changed for ' + context)
                    const denied = !!main.querySelector('.op-refusal')
                    const permit = (step.allowed as readonly string[]).includes(actor)
                    if (denied === permit)
                      throw Error((denied ? 'Unexpected refusal ' : 'Unexpected access ') + context)
                    if (
                      denied &&
                      main.querySelector(
                        '#slot-save,#editor-preview,#publish-all,#preview,#manual-name,#book,#shop-ticket,#practice-book-1,#apply-limit,#ack,#agenda-calendar',
                      )
                    )
                      throw Error('Protected action exposed to ' + context)
                    if (
                      step.screen.startsWith('item/') &&
                      !get('item-detail')?.innerText.includes(step.screen.slice(5))
                    )
                      throw Error('Missing detail for ' + context)
                    if (
                      !guided &&
                      !step.screen.startsWith('item/') &&
                      !!get('go-' + step.screen) !== permit
                    )
                      throw Error('Menu mismatch for ' + context)
                    count++
                  }
                }
                if (guided) {
                  const finish = get('finish')
                  if (!finish) throw Error('Missing end of journey')
                  finish.click()
                }
                return count
              },
              { steps, stage, number, model: convention.id, actors, guided: mode === 'guided' },
            )
            expect(checked).toBe(steps.length * actors.length)
          })
        }
        expect(await page.pageErrors()).toEqual([])
      },
    )
  }
}
