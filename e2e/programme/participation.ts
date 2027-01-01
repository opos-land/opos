import { step, type Journey } from './pilot'
export const participation: Journey[] = [
  {
    id: 'UC-05',
    title: 'publish a manual speaker without exposing their contact',
    stage: 2,
    steps: [
      step('write', 'people', 'Add a speaker manually with a contact.', async (ui) => {
        await ui.addSpeaker('Atlas', '')
        await ui.addSpeaker('Guest E1', 'pilot@example.test')
        await ui.click('reveal')
        await ui.contains('pilot@example.test')
      }),
      step('read', 'people', 'Check which details are hidden.', async (ui) => {
        await ui.contains('Guest E1')
        await ui.excludes('pilot@example.test')
        await ui.absent('manual-name')
      }),
      step('write', 'release', 'Check the public cast before publication.', async (ui) => {
        await ui.contains('Guest E1')
        await ui.open('programme')
        await ui.excludes('Guest E1')
        await ui.resume()
        await ui.click('publish-all')
        await ui.as('guest')
        await ui.open('programme')
        await ui.contains('Guest E1')
        await ui.excludes('pilot@example.test')
      }),
    ],
  },
  {
    id: 'UC-06',
    title: 'keep assessments private while confirming a speaker',
    stage: 2,
    steps: [
      step('candidate', 'people', 'Submit a panel role application.', async (ui) => {
        await ui.select('format', 'panel')
        await ui.fill('why', 'I run a cartography club')
        await ui.click('submit-proposal')
        await ui.absent('submit-proposal')
      }),
      step('write', 'people', 'Offer a role to the candidate.', async (ui) => {
        await ui.contains('I run a cartography club')
        await ui.click('record-assessment')
        await ui.contains('Enter a note', 'pilot-status')
        await ui.fill('assessment', '   ')
        await ui.click('record-assessment')
        await ui.contains('Enter a note', 'pilot-status')

        await ui.fill('assessment', 'Private assessment')
        await ui.click('record-assessment')
        await ui.contains('Private assessment')
        ui.check((await ui.field('assessment').inputValue()) === '', 'cleared note')

        await ui.click('offer')
        await ui.visible('expire-invite')
      }),
      step('candidate', 'people', 'Accept the invitation and confirm the time.', async (ui) => {
        await ui.excludes('Private assessment')
        await ui.click('accept-role')
        await ui.click('confirm-coConfirmed')
      }),
      step('write', 'people', 'Check the cast and record readiness.', async (ui) => {
        if (await ui.enabled('ready')) await ui.click('ready')

        await ui.open('release')
        await ui.click('publish-all')
        await ui.open('programme')
        await ui.contains('Comet')
      }),
    ],
  },
  {
    id: 'UC-10',
    title: 'limit access to a private rating',
    stage: 2,
    steps: [
      step('attendee', 'reviews', 'Rate W-17 privately.', async (ui) => {
        await ui.select('pilot-rating', 4)
        await ui.click('save-rating')
        await ui.contains('4 / 5')
      }),
      step('self', 'reviews', 'Check speaker access.', async (ui) => {
        await ui.contains('4 / 5')
      }),
      step('guest', 'reviews', 'Confirm that the private rating is hidden.', async (ui) => {
        await ui.excludes('4 / 5')
        await ui.absent('save-rating')
      }),
    ],
  },
  {
    id: 'UC-13',
    title: 'grant contact access independently of private exports',
    stage: 5,
    steps: [
      step('write', 'people', 'Add a speaker manually with a contact.', async (ui) => {
        await ui.addSpeaker('Guardian', 'test@example.test')
      }),
      step('read', 'people', 'Inspect the available speaker details.', async (ui) => {
        await ui.contains('Guardian')
        await ui.excludes('test@example.test')
        await ui.absent('reveal')
      }),
      step('head', 'settings', 'Change the contact grant.', async (ui) => {
        await ui.click('contact-access')
      }),
      step('read', 'people', 'Compare contact access with export rights.', async (ui) => {
        await ui.click('reveal')
        await ui.contains('test@example.test')
        await ui.absent('private-export')
        await ui.absent('manual-contact')
      }),
    ],
  },
  {
    id: 'UC-14',
    title: 'prevent a former holder from attaching a private ticket reference',
    stage: 3,
    steps: [
      step('tickets', 'access', 'Transfer T-A or cancel T-D.', async (ui) => {
        await ui.select('shop-ticket', 'T-A')
        await ui.select('event', 'transfer')
        await ui.click('apply-event')
      }),
      step('help', 'access', 'Verify the ticket at the desk.', async (ui) => {
        await ui.select('desk-ticket', 'T-A')
        await ui.disabled('verify')
      }),
      step('buyer', 'issues', 'Check the reference before submitting a report.', async (ui) => {
        await ui.select('issue-place', 'booking')
        ui.check(
          !(await ui.field('issue-mode').locator('option[value="personal"]').count()),
          'former holder blocked',
        )
        await ui.absent('issue-preview')
        await ui.fill('issue-body', 'Issue after transfer')
        await ui.click('issue-send')
        await ui.visible('issue-receipt')
        await ui.visible('issue-new')
        await ui.absent('issue-send')
        await ui.as('head')
        await ui.excludes('T-A', 'issue-inbox')
      }),
    ],
  },
  {
    id: 'UC-15',
    title: 'separate a proposal revision from contribution credit',
    stage: 2,
    steps: [
      step('candidate', 'people', 'Submit a proposal.', async (ui) => {
        await ui.select('format', 'lab')
        await ui.fill('why', 'Map workshop')
        await ui.click('submit-proposal')
        await ui.absent('submit-proposal')
      }),
      step('write', 'people', 'Ask for a revision.', async (ui) => {
        await ui.click('revise')
      }),
      step('candidate', 'people', 'Correct the proposal and resubmit.', async (ui) => {
        await ui.fill('revision', 'Updated workshop description')
        await ui.click('resubmit')
      }),
      step('write', 'people', 'Review the corrected proposal and offer a role.', async (ui) => {
        await ui.contains('Updated workshop description')

        await ui.absent('record-credit')
        await ui.click('offer')
      }),
      step('candidate', 'people', 'Accept the role in the revised proposal.', async (ui) => {
        await ui.click('accept-role')
      }),
      step(
        'write',
        'people',
        'Assess the contribution and refer it to tickets for a manual decision.',
        async (ui) => {
          await ui.select('contribution', 'support')
          await ui.click('record-credit')
          await ui.disabled('record-credit')
        },
      ),
    ],
  },
  {
    id: 'UC-19',
    title: 'retain a rating after cancellation until approved expiry',
    stage: 5,
    steps: [
      step('write', 'release', 'Cancel W-17 and confirm.', async (ui) => {
        await ui.as('attendee')
        await ui.open('reviews')
        await ui.select('pilot-rating', 5)
        await ui.click('save-rating')
        await ui.contains('5 / 5')
        await ui.resume()
        await ui.click('cancel-item')
        await ui.click('confirm-cancel')
      }),
      step('attendee', 'item/W-17', 'Check the cancellation on the original link.', async (ui) => {
        await ui.contains('Cancelled', 'item-detail')
        await ui.absent('detail-alert')
        await ui.open('reviews')
        await ui.contains('5 / 5')
        await ui.absent('save-rating')
        await ui.resume()
      }),
      step('head', 'settings', 'Inspect closure and retention separately.', async (ui) => {
        await ui.click('finish-edition')
        await ui.click('close-edition')
        await ui.absent('go-editor')
        await ui.select('retention', 'reviews')
        await ui.fill('retention-owner', 'org')
        await ui.fill('retention-date', '2027-06-22')
        await ui.click('set-retention')
        await ui.fill('review-date', '2027-06-22')
        await ui.click('run-calendar')
        await ui.click('retention-approved')
        await ui.click('expire-data')
        await ui.visible('expired-reviews')
        await ui.as('attendee')
        await ui.open('reviews')
        await ui.excludes('5 / 5')
      }),
    ],
  },
  {
    id: 'UC-25',
    title: 'route a barrier report to the selected room and reply privately',
    stage: 5,
    steps: [
      step(
        'attendee',
        'venue',
        'Select Room B as the destination, require a step-free route and report the barrier for Room B.',
        async (ui) => {
          await ui.click('accessible-only')
          await ui.visible('way-found')
          await ui.select('to-node', 'B')
          await ui.visible('no-way')
          await ui.contains('Room B', 'venue-issue')

          await ui.click('venue-issue')

          ui.check((await ui.field('issue-room').inputValue()) === 'B', 'target matches room B')
          await ui.select('issue-category', 'access')
          await ui.select('issue-mode', 'account')
          await ui.fill('issue-body', 'Stairs block access to the room')
          await ui.click('issue-send')
          await ui.visible('issue-receipt')
          await ui.visible('issue-new')
          await ui.absent('issue-send')
          await ui.visible('issue-history')
        },
      ),
      step('write', 'issues', 'Check the assigned case and reply channel.', async (ui) => {
        await ui.contains('Stairs block access', 'issue-inbox')
        await ui.contains('Tower · L2 · Room B', 'issue-inbox')
        await ui.excludes('Room A', 'issue-inbox')

        await ui.click('case-start-1')
        await ui.fill('reply-1', 'We will check the route')
        await ui.click('send-reply-1')
        await ui.click('decision-confirm')
        await ui.click('case-resolve-1')
        await ui.disabled('case-resolve-1')
        await ui.as('attendee')
        await ui.contains('We will check the route', 'issue-history')
        await ui.as('guest')
        await ui.absent('issue-history')
      }),
    ],
  },
  {
    id: 'UC-27',
    title: 'link a manual speaker separately from confirming an appearance',
    stage: 5,
    steps: [
      step('manual', 'people', 'Check that no account is linked by default.', async (ui) => {
        await ui.absent('claim')
        await ui.absent('confirm-guestConfirmed')
      }),
      step(
        'write',
        'people',
        'Add a manual speaker and invite them to link one appearance.',
        async (ui) => {
          await ui.addSpeaker('Guest A', 'a@example.test')
          await ui.addSpeaker('Guest B', 'b@example.test')
          await ui.select('claim-target', '1')
          await ui.click('invite')
        },
      ),
      step('manual', 'people', 'Accept the link and confirm the time separately.', async (ui) => {
        await ui.click('claim')
        await ui.visible('confirm-guestConfirmed')
        await ui.click('confirm-guestConfirmed')

        await ui.as('write')
        await ui.contains('Guest B')
        await ui.excludes('b@example.test')
      }),
    ],
  },
]
