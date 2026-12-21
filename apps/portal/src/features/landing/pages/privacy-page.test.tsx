import { i18n } from '@lingui/core'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { PrivacyPage } from './privacy-page'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

// The policy states what PRODUCT.md 10 states about two-factor authentication.
describe('PrivacyPage', () => {
  const text = () => {
    const { container } = renderWithProviders(<PrivacyPage />)
    return container.textContent ?? ''
  }

  it('says what two-factor authentication stores, and that only hashes of the recovery codes stay', () => {
    const page = text()

    expect(page).toContain('two-factor authentication')
    expect(page).toContain('ten one-time recovery codes')
    expect(page).toContain('only their hashes')
  })

  it('names the email that tells you two-factor authentication was turned off', () => {
    expect(text()).toContain('two-factor authentication is turned off')
  })

  it('says how long unused and used recovery codes stay', () => {
    const page = text()

    expect(page).toContain(
      'Your unused recovery codes: until you turn off two-factor authentication.',
    )
    expect(page).toContain(
      'The hash of a recovery code you have used: as a record, until you delete the account.',
    )
  })

  it('lists two-factor authentication among what goes with a deleted account', () => {
    expect(text()).toContain('two-factor authentication with its recovery codes')
  })

  // docs/specs/0034-pending-invitations.md, I1 and I8.
  it('says how long an invitation to a team keeps the address it went to', () => {
    expect(text()).toContain(
      'An invitation to a convention’s team, with the email address it was sent to and the permissions it offers: until it is accepted or withdrawn, or 30 days after it expires. An invitation of a suspended convention may stay longer: until the convention is restored or deleted.',
    )
  })

  it('says that a team keeps whom it invited, and who sees it', () => {
    const page = text()

    expect(page).toContain(
      'When you are invited to a convention’s team: your email address and the permissions offered to you.',
    )
    expect(page).toContain(
      'The organizers who may view a convention’s team see its invitations. Whoever opens the link of an invitation sees the email address it was sent to.',
    )
  })

  it('lists the invitations you sent among what goes with a deleted account', () => {
    expect(text()).toContain('the invitations you sent that nobody has accepted yet go with it')
  })

  // docs/specs/0016-public-profile.md, M6.
  it('says what a profile holds and that the account publishes it', () => {
    const page = text()

    expect(page).toContain(
      'Your profile, if you fill it in: a description, pronouns, a city or region, links and interests, and your avatar.',
    )
    expect(page).toContain('private until you publish it')
  })

  // docs/specs/0017-public-name.md, Screens: the privacy page.
  it('says who sees the first and the last name, and that anyone reads the public name', () => {
    const page = text()

    expect(page).not.toContain('nickname')
    expect(page).toContain(
      'Your account: your first and last name, your public name, your email address and the interface language you choose.',
    )
    expect(page).toContain(
      'Only the organizers of the conventions you buy from or work with, and the administrators of OPOS, see your first and last name; your public name is read by anyone.',
    )
    expect(page).toContain(
      'Your public name is shown on your profile and, when you are a speaker, in the programme; your first and last name never are.',
    )
  })

  it('says who reads a published profile, an avatar and the public name', () => {
    const page = text()

    expect(page).toContain('A published profile is read by anyone, with no sign-in')
    expect(page).toContain('Your avatar is public from the moment you upload it')
    expect(page).toContain('when you are a speaker, in the programme')
  })

  it('says what a report of a profile keeps, and for how long', () => {
    const page = text()

    expect(page).toContain('the email address, if you give one')
    expect(page).toContain('twelve months after it was closed')
  })

  it('lists the profile and the avatar among what goes with a deleted account', () => {
    expect(text()).toContain('your profile with its avatar')
  })

  // docs/adr/0129: the maps' tiles come from OpenFreeMap with no consent asked.
  it('names the service the maps load from, what it receives and that it keeps no address', () => {
    const page = text()

    expect(page).toContain('OpenFreeMap')
    // Every map: the portal's, on the home page and an edition's, and the panel's.
    expect(page).toContain(
      'The maps of the portal, on the home page and on an edition’s page, and the map in the panel on which organizers set the way to their venue',
    )
    expect(page).toContain('and in letting organizers set it')
    expect(page).toContain('your IP address and what your browser says of itself')
    expect(page).toContain('keeps no IP address in its access logs')
    expect(page).toContain('sets no cookie')
  })

  it('says what an error report holds, what is taken out of it, where it stays and for how long', () => {
    const page = text()

    expect(page).toContain('what failed, where in the code of OPOS and in which version')
    expect(page).toContain('takes out email addresses and anything that looks like a password')
    expect(page).toContain('stay in our infrastructure in the EU')
    expect(page).toContain('the message of an error may quote a value it failed on')
    expect(page).toContain(
      'in its channel on Discord, a service outside the EU; both name the error and quote its message',
    )
    expect(page).toContain('kept for 14 days')
  })
})
