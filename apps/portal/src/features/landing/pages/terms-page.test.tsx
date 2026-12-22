import { i18n } from '@lingui/core'
import { CONTACT_EMAIL } from '@opos/contract'
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { TermsPage } from './terms-page'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

// docs/adr/0201-bind-the-legal-documents-in-polish-under-a-summary-in-plain-language.md: a summary
// in the reader's language that binds nothing, above the terms in Polish, which bind.
describe('TermsPage', () => {
  const summary = () => {
    renderWithProviders(<TermsPage />)
    return screen.getByRole('note')
  }

  // The terms as they bind: the Polish document, whatever the language of the interface.
  const terms = () => {
    renderWithProviders(<TermsPage />)
    return screen.getByRole('region', { name: 'Regulamin' }).textContent ?? ''
  }

  it('names itself the terms of OPOS', () => {
    renderWithProviders(<TermsPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Terms' })).toBeTruthy()
  })

  describe('the summary', () => {
    it('stands above the document, headed in the reader’s language', () => {
      const note = summary()

      expect(within(note).getByRole('heading', { level: 2, name: 'In short' })).toBeTruthy()
      const document = screen.getByRole('region', { name: 'Regulamin' })
      expect(note.compareDocumentPosition(document) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('says in plain words what the terms hold', () => {
      const text = summary().textContent

      expect(text).toContain('OPOS is free.')
      expect(text).toContain('An account is for a person who is 16 or older.')
      expect(text).toContain('your contract is with the convention')
      expect(text).toContain('nothing offensive, hateful or unlawful')
      expect(text).toContain('A person decides')
      expect(text).toContain('you may contest it within 14 days')
      expect(text).toContain(CONTACT_EMAIL)
    })

    it('says it binds nothing, and that the terms in force are the Polish text, from their day', () => {
      expect(summary().textContent).toContain(
        'This summary is not part of the terms. The terms in force from December 21, 2026 are the Polish text below.',
      )
    })
    it('writes the day in the reader’s language', () => {
      i18n.loadAndActivate({ locale: 'pl', messages: {} })
      try {
        expect(summary().textContent).toContain('The terms in force from 21 grudnia 2026')
      } finally {
        i18n.loadAndActivate({ locale: 'en', messages: {} })
      }
    })
  })

  describe('the document', () => {
    it('is in Polish, headed by its own title', () => {
      renderWithProviders(<TermsPage />)

      const document = screen.getByRole('region', { name: 'Regulamin' })
      expect(document.getAttribute('lang')).toBe('pl')
      expect(within(document).getByRole('heading', { level: 2, name: 'Regulamin' })).toBeTruthy()
    })

    it('fills in every value it names', () => {
      expect(terms()).not.toContain('{{')
    })

    // docs/specs/0016-public-profile.md, M1-M5.
    it('says that an account is for a person of 16 or older, and that a younger attendee needs none', () => {
      const text = terms()

      expect(text).toContain('Konto przeznaczone jest dla osób, które ukończyły 16 lat.')
      expect(text).toContain('Nie potrzebują go także do udziału w wydarzeniu')
      expect(text).toContain('może zakupić rodzic, opiekun prawny lub inna osoba')
    })

    it('says what a name and a profile may not hold: the rules a takedown rests on', () => {
      const text = terms()

      expect(text).toContain('Profil i nazwa publiczna są twoje własne.')
      expect(text).toContain('cudzego zdjęcia, cudzego imienia i nazwiska ani cudzej tożsamości')
      expect(text).toContain('Nic obraźliwego, nienawistnego ani bezprawnego.')
      expect(text).toContain('Żadnego spamu ani reklamy.')
      expect(text).toContain('zdjęcie, które masz prawo pokazać')
    })

    // docs/specs/0017-public-name.md, U2.
    it('says that the public name is what everyone sees of an account', () => {
      const text = terms()

      expect(
        screen.getByRole('heading', { level: 3, name: 'Twoja nazwa publiczna, awatar i profil' }),
      ).toBeTruthy()
      expect(text).toContain('Twoja nazwa publiczna jest widoczna wszędzie tam')
    })

    it('says that anyone may report a published profile', () => {
      expect(terms()).toContain('Opublikowany profil zgłosisz z jego strony.')
    })

    it('says what an administrator may do about a profile and a name, and nothing else', () => {
      const text = terms()

      expect(text).toContain('Mogą zdjąć profil')
      // docs/specs/0017-public-name.md, C1.
      expect(text).toContain('Mogą wyczyścić nazwę publiczną konta.')
      expect(text).toContain('Administratorzy nie zmieniają niczego więcej w treści profilu.')
      expect(text).toContain('z którą jego zasadą')
    })

    it('says how a decision is contested, and names the address to write to', () => {
      const text = terms()

      expect(text).toContain('prosząc o ponowne sprawdzenie')
      expect(text).toContain(
        'Odwołanie możesz złożyć w ciągu 14 dni od otrzymania informacji o decyzji',
      )
      expect(text).toContain(
        'Odpowiedzi udzielimy e-mailem w ciągu 14 dni od otrzymania odwołania.',
      )
      expect(text).toContain(CONTACT_EMAIL)
    })

    // The Electronic Services Act, Art. 5: who provides the service.
    it('names who runs OPOS, with the business, its address and NIP', () => {
      expect(terms()).toContain(
        'Platformę prowadzi Jakub Neumann (działalność gospodarcza pod firmą Jakub Neumann Yavi), ul. Kazimierza Morawskiego 5 lok. 127, 30-102 Kraków, NIP: 6772248186.',
      )
    })

    // The Consumer Rights Act, Art. 12a: the main parameters of the ranking.
    it('says what OPOS offers, that it is free, and how the list of editions is ordered', () => {
      const text = terms()

      expect(text).toContain(
        'Jedno konto działa na wszystkich wydarzeniach, które z niej korzystają.',
      )
      expect(text).toContain('Konto oraz korzystanie z serwisu są bezpłatne.')
      expect(text).toContain(
        'Lista pokazuje nadchodzące edycje według dnia rozpoczęcia, od najbliższej, a minione według dnia zakończenia, od najpóźniej zakończonej.',
      )
      expect(text).toContain('Konwenty nie płacą za wyższe miejsce na liście.')
    })

    // The Electronic Services Act, Art. 8: how the contract is entered and ended.
    it('says how the contract is entered and ended, and when OPOS may end it', () => {
      const text = terms()

      expect(text).toContain('zawierasz z OPOS umowę na czas nieokreślony')
      expect(text).toContain('Usunięcie kończy umowę. Kupione akredytacje pozostają ważne.')
      expect(text).toContain('z zachowaniem 30 dni wypowiedzenia, gdy kończy działanie platformy')
      expect(text).toContain('ze skutkiem natychmiastowym, gdy poważnie albo uporczywie naruszasz')
    })

    it('says what a device needs to use OPOS', () => {
      expect(terms()).toContain('z włączonym JavaScript i plikami cookie')
    })

    it('says the contract of a ticket is with the convention, and who answers for what', () => {
      const text = terms()

      expect(text).toContain(
        'OPOS udostępnia platformę, na której do tego dochodzi, i nie jest stroną tej umowy.',
      )
      expect(text).toContain('czy organizator jest przedsiębiorcą')
      expect(text).toContain('regulamin sprzedaży konwentu')
      expect(text).toContain('przepisy o prawach konsumenta nie mają zastosowania')
      expect(text).toContain('reklamacje dotyczące działania platformy')
    })

    // Regulation (EU) 2022/2065, Art. 16 and 18.
    it('says who may report unlawful content, how, and what a report holds', () => {
      const text = terms()

      expect(text).toContain('obowiązują też w opiniach i komentarzach do nich')
      expect(text).toContain(
        `Opinię, komentarz i każdą inną treść zgłosisz e-mailem na ${CONTACT_EMAIL}.`,
      )
      expect(text).toContain(
        'oświadczenie, że w dobrej wierze uważasz zgłoszenie za dokładne i kompletne',
      )
      expect(text).toContain('informujemy o tym policję lub prokuraturę')
    })

    // Regulation (EU) 2022/2065, Art. 17.
    it('says what the email of an administrator’s decision holds', () => {
      const text = terms()

      expect(text).toContain('Mogą ukryć opinię lub komentarz do niej')
      expect(text).toContain('w tym czy wynika ona ze zgłoszenia')
      expect(text).toContain('możesz dochodzić swoich praw przed sądem')
    })

    it('says how a complaint is made and answered, and which go to the convention', () => {
      const text = terms()

      expect(text).toContain('Odpowiemy e-mailem w ciągu 14 dni od otrzymania reklamacji.')
      expect(text).toContain('Reklamacje akredytacji, towarów i płatności rozpatruje konwent')
    })

    // Regulation (EU) 2022/2065, Art. 11 and 12.
    it('names the point of contact for users and authorities, and its languages', () => {
      const text = terms()

      expect(text).toContain('nasz punkt kontaktowy dla użytkowników oraz dla organów')
      expect(text).toContain('Piszemy po polsku i po angielsku.')
    })

    it('says how the terms change, which law applies and from when they are in force', () => {
      const text = terms()

      expect(text).toContain('Regulamin możemy zmienić z ważnej przyczyny')
      expect(text).toContain('Umowa podlega prawu polskiemu.')
      expect(text).toContain('Regulamin obowiązuje od 21 grudnia 2026.')
    })

    it('heads each part the law asks for', () => {
      renderWithProviders(<TermsPage />)

      for (const name of [
        'Kto prowadzi OPOS',
        'Czym jest OPOS',
        'Zawarcie i rozwiązanie umowy',
        'Wymagania techniczne',
        'Zakupy akredytacji',
        'Opinie i komentarze do nich',
        'Zgłoszenia',
        'Reklamacje',
        'Kontakt',
        'Zmiany regulaminu i prawo właściwe',
      ]) {
        expect(screen.getByRole('heading', { level: 3, name })).toBeTruthy()
      }
    })

    it('links the privacy policy', () => {
      renderWithProviders(<TermsPage />)

      expect(screen.getByRole('link', { name: 'polityka prywatności' }).getAttribute('href')).toBe(
        '/privacy',
      )
    })

    it('says that browsing is under the terms, and that the last head organizer hands the role over', () => {
      const text = terms()

      expect(text).toContain('korzystasz z niego na tych zasadach do chwili zamknięcia strony')
      expect(text).toContain(
        'Jeśli jesteś ostatnim głównym organizatorem konwentu, przed usunięciem konta musisz przekazać tę rolę',
      )
    })

    it('says that ending the contract is told by email, with its grounds, decided by a person', () => {
      expect(terms()).toContain(
        'Gdy rozwiązujemy umowę, piszemy do ciebie e-mail: co zrobiliśmy, na jakiej podstawie i jak się odwołać.',
      )
    })

    it('says the buyer sees who the organizer is and how to reach them', () => {
      expect(terms()).toContain('kto jest organizatorem i jak się z nim skontaktować')
    })

    it('says what a review may hold', () => {
      expect(terms()).toContain('Opinia dotyczy punktu programu. Nie zawiera danych innych osób')
    })

    // Regulation (EU) 2022/2065, Art. 16(4) and (5).
    it('says a report is confirmed, and who learns of the decision', () => {
      const text = terms()

      expect(text).toContain('Jeśli podasz adres e-mail, potwierdzimy otrzymanie zgłoszenia.')
      expect(text).toContain('O decyzji informujemy zgłaszającego i autora treści.')
    })

    it('says a person decides, never a program', () => {
      expect(terms()).toContain('Decyduje człowiek, nigdy program.')
    })

    it('says the terms are free to save, and what a change leaves the user and past orders', () => {
      const text = terms()

      expect(text).toContain('Możesz go zapisać lub wydrukować.')
      expect(text).toContain('Jeśli nie zgadzasz się ze zmianą, możesz usunąć konto.')
      expect(text).toContain('Zmiana nie dotyczy zamówień złożonych przed nią.')
    })
  })
})
