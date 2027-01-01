import { expect } from '@playwright/test'
import { criterion } from './criteria'
criterion(
  'S1-02',
  'keep equal names and known or unknown addresses independent',
  async (u, view) => {
    await view('self', 'operations')
    await u.select('op-area', 'contacts')
    await u.contains('atlas@example.test', 'account')
    await u.as('write')
    await u.fill('email', 'atlas@example.test')
    await u.click('x-add')
    await u.contains('Guest added', 'op-note')
    await u.fill('email', 'new@example.test')
    await u.click('x-add')
    await u.contains('Guest added', 'op-note')
    await u.contains('G1 Atlas', 'guests')
    await u.contains('G2 Atlas', 'guests')
    await u.excludes('@', 'guests')
    await u.as('manual')
    await u.absent('x-reveal')
    await u.contains('No invitations', 'guests')
  },
)
criterion(
  'S1-07',
  'protect separate same-name contacts before and after withdrawal',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'contacts')
    await u.click('x-reveal')
    await u.contains('host@', 'contact')
    await u.absent('x-sub')
    await u.as('candidate')
    await u.click('x-withdraw')
    await u.as('head')
    await u.absent('x-sub')
    await u.click('x-reveal')
    await u.contains('host@', 'contact')
  },
)
criterion(
  'S1-11',
  'withdraw a public credit without rebuilding private profile data',
  async (u, view) => {
    await view('guest', 'operations')
    await u.select('op-area', 'contacts')
    await u.contains('Atlas', 'credit')
    await u.as('self')
    await u.contains('Biography', 'account')
    await u.as('guest')
    await u.as('self')
    await u.click('x-unname')
    await u.as('guest')
    await u.contains('Anon', 'credit')
    await u.excludes('@', 'credit')
    await u.excludes('Legal', 'credit')
    await u.absent('profile')
    await u.absent('photo')
    await u.click('x-language')
    await u.contains('Anon', 'credit')
    expect(JSON.parse(await u.download('x-credits'))).toEqual([{ name: 'Anon' }])
  },
)
criterion(
  'S1-19',
  'expire contact data and disclosure history on independent clocks',
  async (u, view) => {
    await view('head', 'operations')
    await u.select('op-area', 'contacts')
    await u.click('x-reveal')
    await u.click('hold')
    await u.select('clock', '30')
    await u.absent('x-reveal')
    await u.absent('contact')
    await u.contains('1 event', 'audit')
    await u.excludes('@', 'audit')
    await u.click('hold')
    await u.contains('Deleted', 'audit')
    await u.select('clock', '90')
    await u.contains('0 events', 'audit')
  },
)
criterion(
  'S2-01',
  'keep a private call preview and outside intake separate from submissions',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'calls')
    await u.click('x-preview')
    await u.click('x-manual')
    await u.click('x-import')
    await u.contains('Manual', 'sources')
    await u.contains('Imported', 'sources')
    await u.contains('0 receipts', 'sources')
    await u.as('candidate')
    await expect(u.field('outside')).toHaveAttribute('href', /^(#|https:)/)
    await u.absent('x-submit')
    await u.absent('receipt')
    await u.excludes('Private question', 'call')
  },
)
criterion(
  'S2-02',
  'require approvals before opening format-specific intake in an empty edition',
  async (u, view) => {
    await view('read', 'operations')
    await u.select('op-area', 'calls')
    await u.absent('x-launch')
    await u.as('write')
    await u.click('x-launch')
    await u.contains('Approval', 'op-note')
    await u.click('approved')
    await u.click('x-launch')
    await u.contains('Retention', 'op-note')
    await u.click('retain')
    await u.fill('opens', '2027-07-01T10:00')
    await u.click('x-launch')
    await u.contains('Window', 'op-note')
    await u.fill('opens', '2027-06-01T10:00')
    await u.click('x-launch')
    await u.as('candidate')
    await u.contains('1–30 June', 'call')
    await u.contains('No public programme', 'call')
    await u.contains('Equipment', 'call')
    await u.select('kind', 'host')
    await u.contains('Motivation', 'call')
  },
)
criterion(
  'S2-05',
  'keep a separate contact per application with or without a known slot',
  async (u, view) => {
    await view('candidate', 'operations')
    await u.select('op-area', 'intake')
    await u.click('agree')
    await u.click('share')
    await u.click('x-submit')
    await u.select('kind', 'host')
    await u.click('agree')
    await u.click('share')
    await u.click('x-submit')
    await u.contains('Q&A host', 'receipt')
    await u.contains('Moderate', 'receipt')
    await u.contains('14:00', 'receipt')
    await u.contains('Programme team', 'receipt')
    await u.contains('E1', 'receipt')
    await u.contains('Moderate', 'receipt')
    await u.click('unknown')
    await u.click('agree')
    await u.click('share')
    await u.click('x-submit')
    await u.contains('Unscheduled', 'receipt')
    await u.as('peer')
    await u.contains('host@', 'cases')
    await u.excludes('talk@', 'cases')
  },
)
criterion(
  'S2-09',
  'capture separate permissions and immutable document texts on each receipt',
  async (u, view) => {
    await view('candidate', 'operations')
    await u.select('op-area', 'intake')
    await u.click('x-submit')
    await u.contains('Agreement', 'op-note')
    await u.click('agree')
    await u.click('x-submit')
    await u.contains('Sharing', 'op-note')
    await u.click('share')
    await u.click('x-submit')
    await u.contains('Terms v1', 'receipt')
    await u.contains('Edition v1 A', 'receipt')
    await u.contains('Contact for scheduling.', 'receipt')
    await u.as('write')
    await u.click('x-edit')
    await u.as('candidate')
    await u.click('agree')
    await u.click('share')
    await u.click('x-submit')
    await u.contains('Edition v1 B', 'receipt')
    await u.contains('technical setup', 'receipt')
    await u.select('receiptId', '1')
    await u.contains('Edition v1 A', 'receipt')
    await u.excludes('Edition v1 B', 'receipt')
  },
)
criterion(
  'S2-20',
  'restore focus after validation and reopen the private receipt by keyboard',
  async (u, view) => {
    await view('candidate', 'operations')
    await u.select('op-area', 'intake')
    await u.fill('answer', '')
    await u.field('x-language').press('Enter')
    await expect(u.page.locator('html')).toHaveAttribute('lang', 'pl')
    await u.field('x-submit').press('Enter')
    await expect(u.field('answer')).toBeFocused()
    await u.field('x-language').press('Enter')
    await u.field('x-submit').press('Enter')
    await expect(u.field('answer')).toBeFocused()
    await u.contains('Required', 'op-note')
    await u.fill('answer', 'Confidential')
    await u.click('agree')
    await u.click('share')
    await u.field('x-submit').press('Enter')
    await u.contains('Received', 'op-note')
    await u.field('x-close').press('Enter')
    await u.absent('receipt')
    await u.field('x-reopen').press('Enter')
    await u.contains('Confidential', 'receipt')
    await u.as('rival')
    await u.absent('receipt')
    await u.absent('answer')
    await u.excludes('Confidential', 'call')
  },
)
criterion(
  'S3-01',
  'accept an anonymous unscheduled submission without a committee',
  async (u, view) => {
    await view('candidate', 'operations')
    await u.select('op-area', 'intake')
    await u.click('anonymous')
    await u.click('agree')
    await u.click('share')
    await u.click('x-submit')
    await u.as('write')
    await u.click('x-accept')
    await u.contains('SUB-01 · PL · Anon', 'cases')
    await u.contains('1 appearance', 'cases')
    await u.absent('x-accept')
    await u.as('candidate')
    await u.contains('Unscheduled', 'call')
    await u.absent('x-confirm-slot')
    await u.as('guest')
    await u.excludes('SUB-01', 'call')
  },
)
