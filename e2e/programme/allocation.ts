import { step, type Journey } from './pilot'
export const allocation: Journey[] = [
  {
    id: 'UC-11',
    title: 'replay an allocation without leaking another player’s list',
    stage: 4,
    steps: [
      step('write', 'allocation', 'Close lists, approve the result and replay it.', async (ui) => {
        await ui.total('places', 21)
        await ui.click('freeze')
        await ui.click('award')
        await ui.click('replay')
        await ui.total('lists', 43)
      }),
      step('player', 'allocation', 'Check the outcome for L01.', async (ui) => {
        await ui.contains('L01')
        await ui.excludes('L02')
      }),
      step('rival', 'allocation', 'Compare the outcome for L02.', async (ui) => {
        await ui.contains('L02')
        await ui.excludes('L01')
      }),
    ],
  },
  {
    id: 'UC-21',
    title: 'reuse the active booking allowance when an item ends',
    stage: 3,
    rule: 'active',
    steps: [
      step('player', 'practice', 'Book once, open the later pool and book again.', async (ui) => {
        await ui.click('practice-book-1')
        await ui.visible('confirmed-1')
        await ui.disabled('practice-book-2')
        await ui.click('practice-late')
        await ui.click('practice-book-2')
        await ui.visible('confirmed-2')
        await ui.disabled('practice-book-3')
      }),
      step('player', 'practice', 'End one event and reuse the free allowance.', async (ui) => {
        await ui.click('practice-end-1')
        await ui.absent('confirmed-1')
        await ui.click('practice-book-3')
        await ui.visible('confirmed-3')
        await ui.total('active', '2 / 2')
        await ui.click('practice-withdraw-2')
        await ui.total('active', '1 / 2')
      }),
    ],
  },
  {
    id: 'UC-22',
    title: 'open the queue in a later pool and promote in order',
    stage: 3,
    rule: 'phased',
    steps: [
      step('player', 'practice', 'Open the later pool and join the queue.', async (ui) => {
        await ui.absent('practice-queue')
        await ui.click('practice-late')
        await ui.click('practice-queue')
        await ui.contains('#1', 'queue-position')
      }),
      step('rival', 'practice', 'Join second.', async (ui) => {
        await ui.click('practice-queue')
        await ui.contains('#2', 'queue-position')
      }),
      step('write', 'practice', 'Release one place.', async (ui) => {
        await ui.total('waiting', 2)
        await ui.click('practice-release')
        await ui.total('waiting', 1)
      }),
      step('player', 'practice', 'Check your promotion.', async (ui) => {
        await ui.visible('promoted')
        await ui.as('rival')
        await ui.contains('#1', 'queue-position')
        await ui.click('leave-example')
        await ui.visible('practice-queue')
      }),
    ],
  },
  {
    id: 'UC-23',
    title: 'handle withdrawals, refusals and approval independently',
    stage: 3,
    rule: 'delayed',
    steps: [
      step(
        'player',
        'practice',
        'Apply with a ticket and check the pending status.',
        async (ui) => {
          await ui.click('practice-apply')
          await ui.visible('application-pending')
          await ui.absent('application-accepted')
          await ui.absent('practice-approve')
          await ui.click('practice-withdraw')
          await ui.absent('application-pending')
          await ui.click('practice-apply')
        },
      ),
      step('write', 'practice', 'Confirm the application.', async (ui) => {
        await ui.click('decline-request-0')
        await ui.as('player')
        await ui.absent('application-accepted')
        await ui.click('practice-apply')
        await ui.visible('application-pending')
        await ui.resume()
        await ui.click('practice-approve')
      }),
      step('player', 'practice', 'Verify the confirmed place.', async (ui) => {
        await ui.visible('application-accepted')
        await ui.as('rival')
        await ui.absent('application-accepted')
      }),
    ],
  },
]
