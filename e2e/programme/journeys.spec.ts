import { test } from '@playwright/test'
import { conventions, Pilot } from './pilot'
import { journeys } from './journeys'

for (const convention of conventions) {
  for (const mode of ['guided', 'full'] as const) {
    test.describe(
      `${convention.name} / ${mode}`,
      { tag: ['@journey', '@' + convention.id, '@' + mode] },
      () => {
        for (const journey of journeys) {
          test(`${journey.id} ${journey.title}`, async ({ page, isMobile }) => {
            const ui = new Pilot(page, isMobile, convention, mode)
            await ui.start(journey)
            for (const [index, task] of journey.steps.entries()) {
              await test.step(`${task.actor} / ${task.instruction}`, async () => {
                await ui.enter(task, index, journey.rule)
                await task.run(ui)
              })
            }
            await ui.finish(journey)
          })
        }
      },
    )
  }
}
