import { test, type Page } from '@playwright/test'
import { conventions, Pilot, type Actor } from './pilot'

export type View = (actor: Actor, screen: string) => Promise<void>
type Rehearsal = (ui: Pilot, view: View, popup: (id: string) => Promise<Page>) => Promise<void>

// The identifier links a local rehearsal to the acceptance row. Product fixtures remain separate.
export function criterion(id: string, title: string, run: Rehearsal) {
  for (const convention of conventions) {
    test.describe(convention.name, { tag: ['@criteria', '@' + convention.id] }, () => {
      test(id + ' ' + title, async ({ page, isMobile }) => {
        const ui = new Pilot(page, isMobile, convention)
        await ui.load()
        const view: View = async (actor, screen) => {
          await ui.as(actor)
          await ui.open(screen)
        }
        const popup = async (control: string) => {
          const [other] = await Promise.all([page.waitForEvent('popup'), ui.click(control)])
          return other
        }
        await run(ui, view, popup)
        await ui.checkContext()
      })
    })
  }
}

// Reset between mutually exclusive decisions while retaining the convention and viewport.
export async function fresh(ui: Pilot) {
  await ui.page.reload()
  await ui.load()
}
