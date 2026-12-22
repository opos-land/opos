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

  // GDPR Art. 13(1)(a): who the controller is and how to reach them.
  it('names the controller with their business, address and NIP, and where to write', () => {
    const page = text()

    expect(page).toContain(
      'The controller of your account’s data and of what you do on the platform is Jakub Neumann, who runs a business as Jakub Neumann Yavi, ul. Kazimierza Morawskiego 5 lok. 127, 30-102 Kraków, NIP 6772248186.',
    )
    expect(page).toContain('Write to contact@opos.land about your personal data.')
  })

  // docs/PRODUCT.md, 10: the convention controls the data of its orders, OPOS processes it.
  it('says the convention controls the data of its orders and OPOS processes it on its behalf', () => {
    const page = text()

    expect(page).toContain('the controller of the data of an order is the convention that sells')
    expect(page).toContain('on the convention’s behalf and on its instructions')
    expect(page).toContain('named on every page of its shop and in the emails of the order')
    expect(page).toContain(
      'The payment goes through the payment provider the convention chose: Przelewy24 or Stripe.',
    )
    expect(page).toContain('a separate controller of that data')
  })

  // docs/PRODUCT.md, 10: what an order keeps.
  it('lists what an order holds, a ticket holder’s name as given, not a first and last name', () => {
    const page = text()

    expect(page).toContain(
      'the email address given with the order, the ticket holder’s name, as the buyer gives it, and age band, the answers to the edition’s custom fields, the consents accepted',
    )
    expect(page).not.toContain('first name and last name given with the order')
  })

  // GDPR Art. 13(1)(c) and (2)(e).
  it('gives each purpose its legal basis and says what is required for what', () => {
    const page = text()

    expect(page).toContain('Article 6(1) of the GDPR')
    expect(page).toContain('point (b): the contract, which is the platform’s terms')
    expect(page).toContain('point (c)')
    expect(page).toContain('point (f): our legitimate interest')
    expect(page).toContain(
      'Without an email address and a public name you cannot create an account',
    )
  })

  // GDPR Art. 13(1)(e).
  it('names who receives the data and on what terms', () => {
    const page = text()

    expect(page).toContain('We do not sell your data and do not pass it to advertisers.')
    expect(page).toContain('Scaleway SAS, France')
    expect(page).toContain('Supabase, in its data centre in Frankfurt')
    expect(page).toContain('OVH SAS, France')
    expect(page).toContain('Discord, when the team is told of a new error')
    expect(page).toContain(
      'Scaleway, Supabase and OVH process the data only on our instructions, under data processing agreements.',
    )
    expect(page).toContain(
      'Emails leave the platform for Scaleway’s Transactional Email only over an encrypted connection.',
    )
  })

  // GDPR Art. 13(1)(f).
  it('says what leaves the EEA, to whom and on what basis', () => {
    const page = text()

    expect(page).toContain('in the United States and Singapore')
    expect(page).toContain('standard contractual clauses')
    expect(page).toContain('Google LLC in the United States')
    expect(page).toContain('Discord Inc. in the United States')
    expect(page).toContain('EU-US Data Privacy Framework')
  })

  it('says what the server logs record, why and for how long, and what the sign-in records keep', () => {
    const page = text()

    expect(page).toContain(
      'your IP address, the date and time, the web address you asked for and the response code',
    )
    expect(page).toContain('Server logs: 14 days.')
    expect(page).toContain(
      'Our sign-in service records each sign-in and each change of your sign-in methods with your email address and, where it has one, your IP address.',
    )
  })

  // docs/PRODUCT.md, 10, and docs/adr/0082: how long orders, backups and messages stay.
  it('says how long orders, backups and messages stay', () => {
    const page = text()

    expect(page).toContain('for at least five years from the end of their edition')
    expect(page).toContain('They are encrypted and kept for up to six months')
    expect(page).not.toContain('kept under the same rules as the data itself')
    expect(page).toContain(
      'Messages sent to contact@opos.land: until the matter is closed, then at most 12 months',
    )
  })

  // GDPR Art. 13(2)(b), (d) and (f).
  it('lists every right, how to use it, and the supervisory authority', () => {
    const page = text()

    expect(page).toContain('to receive the data we process under a contract')
    expect(page).toContain('to object to processing based on our legitimate interest')
    expect(page).toContain('We answer within a month.')
    expect(page).toContain('We make no automated decisions about you and do not profile you.')
    expect(page).toContain('ul. Stawki 2, 00-193 Warszawa')
  })

  // A review is named by its public name; only the administrators of OPOS learn an anonymous author.
  it('says a review shows the public name, and who may learn an anonymous author', () => {
    const page = text()

    expect(page).toContain('A review shows your public name, or “anonymous” if you choose so')
    expect(page).toContain(
      'only the administrators of OPOS check who wrote it, when a report needs it',
    )
    expect(page).not.toContain('anonymity holds towards everyone')
  })

  // GDPR Art. 14: a ticket holder's data does not come from the ticket holder.
  it('tells a ticket holder ordered for by someone else how to use their rights', () => {
    const page = text()

    expect(page).toContain('An account is for a person of 16 or older.')
    expect(page).toContain('a parent or guardian')
  })

  it('says from when the policy is in force, as a date in the reader’s language', () => {
    expect(text()).toContain('This policy is in force from December 21, 2026.')
  })
})
