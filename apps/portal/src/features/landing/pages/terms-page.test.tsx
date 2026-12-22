import { i18n } from '@lingui/core'
import { CONTACT_EMAIL } from '@opos/contract'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { TermsPage } from './terms-page'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

// docs/specs/0016-public-profile.md, M1-M5: what the platform's terms say.
describe('TermsPage', () => {
  const text = () => {
    const { container } = renderWithProviders(<TermsPage />)
    return container.textContent ?? ''
  }

  it('names itself the terms of OPOS', () => {
    text()

    expect(screen.getByRole('heading', { level: 1, name: 'Terms' })).toBeTruthy()
  })

  it('says that an account is for a person of 16 or older, and that a younger attendee needs none', () => {
    const page = text()

    expect(page).toContain('An account is for a person who is 16 or older.')
    expect(page).toContain('A younger attendee needs no account')
  })

  it('says what a name and a profile may not hold: the three rules a takedown rests on', () => {
    const page = text()

    expect(page).toContain('A profile and a public name are your own.')
    expect(page).toContain('no picture, name or identity of someone else')
    expect(page).toContain('Nothing offensive, hateful or unlawful.')
    expect(page).toContain('No spam and no advertising.')
    expect(page).toContain('a picture you have the right to show')
  })

  // docs/specs/0017-public-name.md, U2.
  it('says that the public name is what everyone sees of an account', () => {
    const page = text()

    expect(
      screen.getByRole('heading', { name: 'Your public name, your avatar and your profile' }),
    ).toBeTruthy()
    expect(page).toContain('Your public name is shown wherever your account is named to everyone')
  })

  it('says that anyone may report a published profile', () => {
    expect(text()).toContain('Anyone may report a published profile, from its page.')
  })

  it('says what an administrator may do about a profile and a name, and nothing else', () => {
    const page = text()

    expect(page).toContain('take a profile down')
    // docs/specs/0017-public-name.md, C1.
    expect(page).toContain('clear the public name of an account')
    expect(page).toContain('They change nothing else of what a profile says.')
    expect(page).toContain('which rule of these terms')
  })

  it('says how a decision is contested, and names the address to write to', () => {
    const page = text()

    expect(page).toContain('ask for a review')
    expect(page).toContain(CONTACT_EMAIL)
  })

  // The Electronic Services Act, Art. 5: who provides the service.
  it('names who runs OPOS, with the business, its address and NIP', () => {
    expect(text()).toContain(
      'OPOS is run by Jakub Neumann, who runs a business as Jakub Neumann Yavi, ul. Kazimierza Morawskiego 5 lok. 127, 30-102 Kraków, NIP 6772248186.',
    )
  })

  // The Consumer Rights Act, Art. 12a: the main parameters of the ranking.
  it('says what OPOS offers, that it is free, and how the list of editions is ordered', () => {
    const page = text()

    expect(page).toContain('One account works at every convention that uses it.')
    expect(page).toContain('An account and the use of OPOS are free.')
    expect(page).toContain(
      'The list shows the coming editions by the day they start, the earliest first, and past ones by the day they ended, the latest first.',
    )
    expect(page).toContain('Conventions do not pay for a higher place on the list.')
  })

  // The Electronic Services Act, Art. 8: how the contract is entered and ended.
  it('says how the contract is entered and ended, and when OPOS may end it', () => {
    const page = text()

    expect(page).toContain('you enter a contract with OPOS for an indefinite period')
    expect(page).toContain('Deleting it ends the contract. The tickets you bought stay valid.')
    expect(page).toContain('with 30 days’ notice, when it closes the platform')
    expect(page).toContain('at once, when you break these terms seriously or repeatedly')
  })

  it('says what a device needs to use OPOS', () => {
    expect(text()).toContain('with JavaScript and cookies turned on')
  })

  it('says the contract of a ticket is with the convention, and who answers for what', () => {
    const page = text()

    expect(page).toContain(
      'OPOS provides the platform where it happens and is not a party to that contract.',
    )
    expect(page).toContain('whether the organizer is a business')
    expect(page).toContain('the convention’s terms of sale')
    expect(page).toContain('the law on consumer rights does not apply')
    expect(page).toContain('complaints about how the platform works')
  })

  // Regulation (EU) 2022/2065, Art. 16 and 18.
  it('says who may report unlawful content, how, and what a report holds', () => {
    const page = text()

    expect(page).toContain('also hold in reviews and their comments')
    expect(page).toContain(
      `A review, a comment and anything else you report by email to ${CONTACT_EMAIL}.`,
    )
    expect(page).toContain(
      'a statement that you believe in good faith that the report is accurate and complete',
    )
    expect(page).toContain('we tell the police or the prosecutor')
  })

  // Regulation (EU) 2022/2065, Art. 17.
  it('says what the email of an administrator’s decision holds', () => {
    const page = text()

    expect(page).toContain('They may hide a review or its comment')
    expect(page).toContain('including whether it followed a report')
    expect(page).toContain('you may also pursue your rights in court')
  })

  it('says how a complaint is made and answered, and which go to the convention', () => {
    const page = text()

    expect(page).toContain('We answer by email within 14 days of receiving the complaint.')
    expect(page).toContain(
      'Complaints about tickets, merchandise and payments are handled by the convention',
    )
  })

  // Regulation (EU) 2022/2065, Art. 11 and 12.
  it('names the point of contact for users and authorities, and its languages', () => {
    const page = text()

    expect(page).toContain('our point of contact for users and for the authorities')
    expect(page).toContain('We write in Polish and in English.')
  })

  it('says how the terms change, which law applies and from when they are in force', () => {
    const page = text()

    expect(page).toContain('We may change these terms for an important reason')
    expect(page).toContain('The contract is governed by Polish law.')
    expect(page).toContain('These terms are in force from December 21, 2026.')
  })

  it('heads each part the law asks for', () => {
    text()

    for (const name of [
      'Who runs OPOS',
      'What OPOS is',
      'Entering and ending the contract',
      'Technical requirements',
      'Buying tickets',
      'Reviews and their comments',
      'Reports',
      'Complaints',
      'Contact',
      'Changes to these terms and the law that applies',
    ]) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy()
    }
  })

  it('links the privacy policy', () => {
    text()

    expect(screen.getByRole('link', { name: 'privacy policy' }).getAttribute('href')).toBe(
      '/privacy',
    )
  })

  it('says that browsing is under the terms, and that the last head organizer hands the role over', () => {
    const page = text()

    expect(page).toContain('you use it under these terms until you close the page')
    expect(page).toContain('The last head organizer of a convention first hands that role over')
  })

  it('says that ending the contract is told by email, with its grounds, decided by a person', () => {
    expect(text()).toContain(
      'When we end the contract, we write to you by email: what we did, on what grounds and how to contest it.',
    )
  })

  it('says the buyer sees who the organizer is and how to reach them', () => {
    expect(text()).toContain('who the organizer is and how to reach them')
  })

  it('says what a review may hold', () => {
    expect(text()).toContain('A review is about the programme item. It holds no one else’s data')
  })

  // Regulation (EU) 2022/2065, Art. 16(4) and (5).
  it('says a report is confirmed, and who learns of the decision', () => {
    const page = text()

    expect(page).toContain('If you give an email address, we confirm that the report arrived.')
    expect(page).toContain('We tell who reported and the author of the content of the decision.')
  })

  it('says a person decides, never a program', () => {
    expect(text()).toContain('A person decides, never a program.')
  })

  it('says the terms are free to save, and what a change leaves the user and past orders', () => {
    const page = text()

    expect(page).toContain('You may save or print them.')
    expect(page).toContain('If you do not agree with a change, you may delete your account.')
    expect(page).toContain('A change does not apply to orders placed before it.')
  })
})
