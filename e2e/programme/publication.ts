import { expect } from '@playwright/test'
import { step, type Journey } from './pilot'
export const publication: Journey[] = [
  {
    id: 'UC-01',
    title: 'publish one move without releasing other drafts',
    stage: 1,
    steps: [
      step('write', 'release', 'Save and publish the W-17 move.', async (ui) => {
        await ui.move()
        await ui.open('programme')
        await ui.contains('14:00')
        await ui.excludes('14:30')
        await ui.resume()
        await ui.click('urgent')
        await ui.contains('v4')
        await ui.contains('Internal draft')
      }),
      step('attendee', 'item/W-17', 'Check the original link and both times.', async (ui) => {
        await ui.contains('14:30', 'item-detail')
        await ui.contains('14:00', 'item-detail')
        await ui.contains('12:04', 'item-detail')
        await ui.excludes('Internal draft')
      }),
      step('guest', 'copies', 'Find the published change.', async (ui) => {
        await ui.contains('14:00')
        await ui.contains('14:30')
        await ui.contains('v4')
        await ui.excludes('Internal draft')

        if (ui.full) {
          await ui.expectOnlyMove()
        } else await ui.excludes('ON-01')
        await ui.open('programme')
        await ui.open('item/ON-01')
        await ui.field('item-detail').waitFor()

        await ui.excludes('12:04', 'item-detail')
        await ui.contains('12:00', 'item-detail')
      }),
    ],
  },
  {
    id: 'UC-02',
    title: 'block a smaller room and preserve the waiting list after a safe move',
    stage: 3,
    steps: [
      step(
        'write',
        'release',
        'Choose B and save the move. Check the capacity block.',
        async (ui) => {
          await ui.move('B')
          await ui.disabled('urgent')
          await ui.disabled('publish-all')
          await ui.total('confirmed', 16)
          await ui.total('waiting', 4)
        },
      ),
      step('attendee', 'item/W-17', 'Check that the old room is still public.', async (ui) => {
        await ui.contains('14:00', 'item-detail')
        await ui.excludes('14:30', 'item-detail')
      }),
      step('write', 'release', 'Choose C and publish the safe move.', async (ui) => {
        await ui.move('C')
        await ui.click('urgent')
        await ui.contains('v4')
        await ui.total('confirmed', 16)
        await ui.total('waiting', 4)
        await ui.open('programme')
        await ui.contains('14:30')
      }),
    ],
  },
  {
    id: 'UC-03',
    title: 'keep a like and reminder separate from a booking',
    stage: 1,
    steps: [
      step('attendee', 'programme', 'Like P-02 and check overlapping times.', async (ui) => {
        await ui.select('filter-0', 'Sat')
        await ui.click('clear-filters')
        await ui.click('like-P-02')
        await ui.contains('W-17 / P-02')
      }),
      step('attendee', 'agenda', 'Open P-02 and change the reminder.', async (ui) => {
        await ui.visible('agenda-P-02')
        await ui.visible('agenda-W-17')
        await ui.visible('overlap-P-02')
        await ui.click('agenda-P-02')
        await ui.click('detail-alert')
        ui.check(await ui.field('detail-alert').isChecked(), 'alert enabled')
        await ui.open('agenda')
        await ui.click('agenda-P-02')
        ui.check(await ui.field('detail-alert').isChecked(), 'alert persisted')
        await ui.resume()
      }),
      step('guest', 'programme', 'Check that the visitor has no personal actions.', async (ui) => {
        await ui.absent('like-P-02')
        await ui.absent('pilot-like')
        await ui.absent('go-agenda')
      }),
    ],
  },
  {
    id: 'UC-04',
    title: 'repeat a sheet import without duplicating an occurrence',
    stage: 1,
    steps: [
      step('write', 'import', 'Preview and stage the sheet. Repeat the import.', async (ui) => {
        await ui.click('preview')
        await ui.click('stage-rows')
        await ui.disabled('stage-rows')

        await ui.click('preview')

        if (await ui.enabled('stage-rows')) await ui.click('stage-rows')
      }),
      step('write', 'release', 'Review pending titles and publish.', async (ui) => {
        await ui.contains('W-18')
        await ui.contains('Cartography II')
        await ui.contains('Internal draft')
        await ui.click('publish-all')
        await ui.contains('v4')
      }),
      step('partner', 'copies', 'Check the version of the public copy.', async (ui) => {
        await ui.contains('v4')
        {
          const raw = await ui.download('export-public')
          ui.check(
            raw.includes('W-18') &&
              raw.includes('Cartography II') &&
              raw.includes('L-09') &&
              raw.includes('R-12'),
            'public copy after import',
          )
        }
        await ui.open('programme')
        await ui.expectItemLinks('W-18', 1)
      }),
    ],
  },
  {
    id: 'UC-16',
    title: 'resolve concurrent edits before publishing',
    stage: 2,
    steps: [
      step('peer', 'release', 'Lock the room and simulate a concurrent change.', async (ui) => {
        await ui.select('lock', 'room')

        await ui.click('stale')
      }),
      step('write', 'release', 'Check the lock and the newer version.', async (ui) => {
        await ui.disabled('save-move')
      }),
      step('peer', 'release', 'Resolve the collision before publishing.', async (ui) => {
        if (await ui.enabled('expire')) await ui.click('expire')

        await ui.click('resolve')

        await ui.as('write')
        await ui.move()
        await ui.click('urgent')
        await ui.contains('v4')
      }),
    ],
  },
  {
    id: 'UC-18',
    title: 'deliver only the published change and offer the configured reporting channel',
    stage: 1,
    steps: [
      step(
        'attendee',
        'programme',
        'Enable a reminder for W-17 before the room change.',
        async (ui) => {
          await ui.click('reminder')
        },
      ),
      step('write', 'release', 'Save and publish the W-17 move.', async (ui) => {
        await ui.move()
        await ui.click('urgent')
      }),
      step(
        'write',
        'copies',
        'Confirm the sign and external copy, then simulate notices.',
        async (ui) => {
          await ui.expectOnlyMove()
          for (const id of ['sign-4', 'copy-4', 'notify-4']) {
            await ui.click(id)
            await ui.disabled(id)
          }
        },
      ),
      step(
        'attendee',
        'agenda',
        'Check the notice and the new time for W-17 in your schedule.',
        async (ui) => {
          await ui.visible('notice-4')
          await ui.contains('14:30')
          await ui.visible('save-notices')
          const notices: unknown = JSON.parse(await ui.download('save-notices'))
          expect(notices).toMatchObject({ items: [{ changes: [{ item: 'W-17' }] }] })
        },
      ),
      step('guest', 'item/W-17', 'Check directions and the contact channel.', async (ui) => {
        await ui.contains('14:30', 'item-detail')
        await ui.absent('notice-4')
        await ui.click('item-issue')
        if (ui.full) {
          await ui.visible('issue-send')
          await ui.absent('issue-contact')
        } else {
          await ui.visible('issue-contact')
          await ui.absent('issue-send')
        }
      }),
    ],
  },
  {
    id: 'UC-24',
    title: 'restrict the editor to one block and restore edition access',
    stage: 5,
    steps: [
      step('head', 'settings', 'Restrict the editor to one block.', async (ui) => {
        await ui.click('block-access')
      }),
      step('write', 'release', 'Check which items can be edited.', async (ui) => {
        await ui.absent('go-editor')
        await ui.disabled('publish-all')
        await ui.absent('preview')
        await ui.excludes('Internal draft')
        await ui.move()
        await ui.visible('urgent')
      }),
      step('head', 'settings', 'Restore edition access.', async (ui) => {
        await ui.click('block-access')
        await ui.as('write')
        await ui.visible('go-editor')
        await ui.open('editor')
        await ui.visible('add-slot')
        await ui.contains('Internal draft')
      }),
    ],
  },
  {
    id: 'UC-26',
    title: 'review a partner suggestion before publishing it',
    stage: 5,
    steps: [
      step('partner', 'copies', 'Suggest a correction to the public copy.', async (ui) => {
        await ui.fill('partner-title', 'Legends 2027')
        await ui.click('suggest')
        await ui.absent('go-release')
      }),
      step('write', 'copies', 'Check the suggestion before staging it.', async (ui) => {
        await ui.contains('Legends 2027')
        await ui.click('accept-partner')
      }),
      step('write', 'release', 'Review the draft independently of publication.', async (ui) => {
        await ui.contains('Legends 2027')
        await ui.open('programme')
        await ui.excludes('Legends 2027')
        await ui.resume()
        await ui.click('publish-all')
        await ui.open('programme')
        await ui.contains('Legends 2027')
      }),
    ],
  },
]
