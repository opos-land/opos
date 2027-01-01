import { criterion } from './criteria'
criterion(
  'D1-02',
  'submit and revise a ranked receipt and reject a duplicate by keyboard',
  async (u, view) => {
    await view('player', 'operations')
    await u.select('op-area', 'games')
    await u.contains('Empty', 'choices')
    await u.click('x-add')
    await u.click('x-add')
    await u.contains('Duplicate', 'op-note')
    await u.select('game', 'RPG-202')
    await u.click('x-add')
    await u.field('x-up').press('Enter')
    await u.field('x-submit').press('Enter')
    await u.contains('RPG-202 › RPG-201', 'slip')
    await u.click('x-remove')
    await u.field('x-submit').press('Enter')
    await u.contains('RPG-202', 'slip')
    await u.excludes('RPG-201', 'slip')
  },
)
criterion(
  'D1-05',
  'preserve the player cap across tickets and point late entrants to walk-in',
  async (u, view) => {
    await view('player', 'operations')
    await u.select('op-area', 'games')
    await u.click('x-ticket')
    await u.contains('2 tickets', 'choices')
    await u.contains('Cap 2', 'choices')
    await u.click('x-add')
    await u.as('write')
    await u.click('x-close')
    await u.as('player')
    await u.click('x-submit')
    await u.contains('Walk-in', 'op-note')
  },
)
criterion(
  'D3-05',
  'resolve two claims for one return and reconcile only that game at the door',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'games')
    await u.click('x-close')
    await u.click('x-approve')
    await u.click('x-confirm')
    await u.click('x-return')
    await u.click('x-compete')
    await u.contains('Already', 'op-note')
    await u.contains('RPG-201 L03', 'live')
    await u.contains('RPG-202 L02', 'live')
    await u.as('door')
    await u.contains('RPG-201 L03', 'copy')
    await u.excludes('L01', 'copy')
  },
)
criterion(
  'D3-06',
  'limit a closed case to one list and revoke access at expiry',
  async (u, view) => {
    await view('head', 'operations')
    await u.select('op-area', 'games')
    await u.click('x-close')
    await u.absent('list')
    await u.click('x-grant')
    await u.contains('L02', 'list')
    await u.excludes('L01', 'list')
    await u.absent('other-list')
    await u.click('x-expire')
    await u.absent('list')
  },
)
criterion(
  'F8-01',
  'compare four policies against the same frozen priority without live changes',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'games')
    await u.click('x-compare')
    await u.contains('Random L02', 'trial')
    await u.contains('Edition L01', 'trial')
    await u.contains('Current L02', 'trial')
    await u.contains('Points L03', 'trial')
    await u.contains('1 changed seat', 'trial')
    await u.contains('No awards', 'live')
    await u.contains('Priority L01', 'live')
  },
)
criterion(
  'F8-03',
  'reject a late policy or trial approval and replay the approved settings',
  async (u, view) => {
    await view('write', 'operations')
    await u.select('op-area', 'games')
    await u.click('x-close')
    await u.click('x-policy')
    await u.contains('Locked', 'op-note')
    await u.click('x-compare')
    await u.click('x-trial')
    await u.contains('Simulation', 'op-note')
    await u.contains('No awards', 'live')
    await u.click('x-approve')
    await u.click('x-confirm')
    await u.click('x-replay')
    await u.contains('Edition L01', 'replay')
    await u.contains('RPG-201 L01', 'live')
  },
)
