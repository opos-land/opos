import { step, type Journey } from './pilot'
export const admission: Journey[] = [
  {
    id: 'UC-07',
    title: 'hand a booking to the verified child and remove buyer access',
    stage: 3,
    steps: [
      step(
        'buyer',
        'access',
        'Compare the orders for A01 and A02. Access to T-B needs verification.',
        async (ui) => {
          await ui.disabled('handoff')
          await ui.contains('A01')
          await ui.contains('A02')
        },
      ),
      step(
        'help',
        'access',
        'Select T-B, verify the ticket, then verify the guardian.',
        async (ui) => {
          await ui.select('desk-ticket', 'T-B')
          await ui.click('verify')
          await ui.click('guardian')
        },
      ),
      step('write', 'seats', 'Release one R-12 place for A02.', async (ui) => {
        await ui.click('release-one')
      }),
      step(
        'buyer',
        'seats',
        'Select T-B, open the read-only order preview, leave it and book for A02.',
        async (ui) => {
          await ui.select('ticket', 'T-B')
          await ui.select('ticket', 'link')
          await ui.absent('book')
          await ui.click('back-order')
          ui.check((await ui.field('ticket').inputValue()) === 'T-B', 'T-B restored')
          await ui.click('book')
          await ui.visible('withdraw')
        },
      ),
      step('buyer', 'access', 'Pass access for A02 to the child.', async (ui) => {
        await ui.click('handoff')
      }),
      step('child', 'seats', 'Check the confirmed place for T-B.', async (ui) => {
        await ui.visible('withdraw')
        await ui.excludes('T-A')
        await ui.contains('Seat confirmed')
      }),
      step('buyer', 'seats', 'Verify that you can no longer manage T-B.', async (ui) => {
        await ui.absent('withdraw')
        ui.check(!(await ui.field('ticket').locator('option[value="T-B"]').count()), 'no T-B')
      }),
    ],
  },
  {
    id: 'UC-08',
    title: 'promote a waiting attendee after the second pool opens',
    stage: 3,
    steps: [
      step('write', 'seats', 'Open the second pool.', async (ui) => {
        await ui.click('second')
        await ui.total('count', 10)
      }),
      step('rival', 'seats', 'Join the waiting list.', async (ui) => {
        await ui.click('book')
        await ui.visible('withdraw')
        await ui.contains('Waiting')
      }),
      step('write', 'seats', 'Release a seat.', async (ui) => {
        await ui.total('queue', 1)
        await ui.click('release-one')
        await ui.total('queue', 0)
        await ui.total('count', 10)
      }),
      step('rival', 'seats', 'Verify the promotion.', async (ui) => {
        await ui.visible('withdraw')
        await ui.contains('Seat confirmed')
      }),
    ],
  },
  {
    id: 'UC-09',
    title: 'hand over the list and admit people through a network interruption',
    stage: 3,
    steps: [
      step('write', 'seats', 'Open the second pool.', async (ui) => {
        await ui.disabled('handover')
        await ui.click('second')
      }),
      step('buyer', 'seats', 'Join the waiting list with T-A.', async (ui) => {
        await ui.click('book')
        await ui.visible('withdraw')
        await ui.contains('Waiting')
      }),
      step('rival', 'seats', 'Join the waiting list with T-C.', async (ui) => {
        await ui.click('book')
        await ui.visible('withdraw')
        await ui.contains('Waiting')
      }),
      step('player', 'seats', 'Join the waiting list with T-D.', async (ui) => {
        await ui.click('book')
        await ui.visible('withdraw')
        await ui.contains('Waiting')
      }),
      step(
        'write',
        'seats',
        'Release one place, check the promotion and hand the R-12 list to the volunteer.',
        async (ui) => {
          await ui.total('queue', 3)
          await ui.click('release-one')
          await ui.total('queue', 2)

          await ui.click('handover')
        },
      ),
      step(
        'door',
        'door',
        'Try an outage, reconnect, acknowledge the list and check T-A.',
        async (ui) => {
          await ui.click('offline')
          await ui.disabled('ack')
          await ui.click('offline')
          await ui.click('ack')
          await ui.visible('check-T-A')
          await ui.click('check-T-A')
          await ui.absent('check-T-A')
        },
      ),
      step(
        'door',
        'door',
        'Go offline again. Skip an absent attendee, admit the next person and a companion, then try the physical queue at 11:20.',
        async (ui) => {
          await ui.click('offline')
          await ui.absent('check-T-A')
          await ui.click('miss')
          await ui.click('admit')
          await ui.click('support')
          await ui.total('door', 0)
          await ui.disabled('walk')
          await ui.click('deadline')
          await ui.click('walk')
          await ui.total('present', 4)
        },
      ),
    ],
  },
  {
    id: 'UC-12',
    title: 'preserve a seat guarantee when switching to free entry',
    stage: 3,
    steps: [
      step('write', 'settings', 'Preview and publish free entry for LIT-114.', async (ui) => {
        await ui.click('free-preview')
        await ui.total('priority', 1)
        await ui.total('refunded', 0)
        await ui.total('pending', 2)
        await ui.click('free-publish')
      }),
      step(
        'attendee',
        'item/LIT-114',
        'Check free entry and the existing guarantee until 13:50.',
        async (ui) => {
          await ui.contains('No sign-up', 'item-detail')
          await ui.contains('13:50', 'item-detail')
          await ui.excludes('No sign-upGuaranteed', 'item-detail')
          await ui.expectGuarantee()
        },
      ),
      step(
        'attendee',
        'agenda',
        'Find LIT-114 in your schedule and compare the guarantee deadline.',
        async (ui) => {
          await ui.visible('agenda-LIT-114')
          await ui.expectDeadline('agenda-LIT-114', '13:50')

          await ui.open('programme')
          await ui.contains('13:50')
        },
      ),
    ],
  },
  {
    id: 'UC-17',
    title: 'distinguish rolling capacity from spendable tokens',
    stage: 3,
    steps: [
      step(
        'buyer',
        'access',
        'Book with a token and withdraw before 13:00. Check that the balance returns to two.',
        async (ui) => {
          await ui.total('balance', 2)
          await ui.total('rolling', 2)
          await ui.click('spend')
          await ui.total('balance', 1)
          await ui.click('withdraw-token')
          await ui.total('balance', 2)
        },
      ),
      step(
        'buyer',
        'access',
        'Book again with a token, advance to 13:00 and withdraw. At 15:00 compare active bookings with the remaining token.',
        async (ui) => {
          await ui.contains('13:00')
          await ui.click('spend')
          await ui.click('cutoff')
          await ui.click('withdraw-token')
          await ui.total('balance', 1)
          await ui.click('end-item')
          await ui.total('rolling', 1)
          await ui.total('balance', 1)

          await ui.contains('13:00')
          await ui.absent('withdraw-token')
          await ui.total('balance', 1)
        },
      ),
    ],
  },
  {
    id: 'UC-20',
    title: 'keep the last place with the first successful buyer',
    stage: 3,
    steps: [
      step('write', 'seats', 'Release the last seat.', async (ui) => {
        await ui.total('count', 5)

        await ui.click('release-one')
      }),
      step('player', 'seats', 'Try to book the place.', async (ui) => {
        await ui.click('book')
        await ui.visible('withdraw')
      }),
      step('rival', 'seats', 'Compare the final place count.', async (ui) => {
        ui.check(/Available online\s+0/.test(await ui.text()), 'no places left')
        await ui.contains('The first pool is full')
        if (await ui.enabled('book')) await ui.click('book')
        await ui.as('write')
        await ui.total('count', 5)
        await ui.total('queue', 0)
      }),
    ],
  },
  {
    id: 'UC-28',
    title: 'change room assignments without retaining access to the old list',
    stage: 3,
    steps: [
      step('door', 'door', 'Check that W-17 is hidden during an R-12 shift.', async (ui) => {
        await ui.contains('R-12')
        await ui.absent('w17-desk')
        await ui.absent('verify-w')
      }),
      step('head', 'settings', 'Grant W-17 and revoke R-12.', async (ui) => {
        await ui.click('grant-w')
        await ui.click('door-access')
      }),
      step('door', 'door', 'Check only the assigned workshop.', async (ui) => {
        await ui.visible('w17-desk')
        await ui.visible('verify-w')
        await ui.absent('offline')
        await ui.excludes('R-12 /')
        await ui.click('verify-w')
        await ui.disabled('verify-w')
      }),
    ],
  },
]
