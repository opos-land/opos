import { i18n } from '@lingui/core'
import { CONTACT_EMAIL } from '@opos/contract'
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { PrivacyPage } from './privacy-page'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const TITLE = 'Polityka prywatności'

// docs/adr/0201-bind-the-legal-documents-in-polish-under-a-summary-in-plain-language.md: a summary
// in the reader's language that binds nothing, above the policy in Polish, which binds.
describe('PrivacyPage', () => {
  const summary = () => {
    renderWithProviders(<PrivacyPage />)
    return screen.getByRole('note')
  }

  // The policy as it binds: the Polish document, whatever the language of the interface.
  const policy = () => {
    renderWithProviders(<PrivacyPage />)
    return screen.getByRole('region', { name: TITLE }).textContent ?? ''
  }

  it('names itself the privacy policy', () => {
    renderWithProviders(<PrivacyPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeTruthy()
  })

  describe('the summary', () => {
    it('stands above the document, headed in the reader’s language', () => {
      const note = summary()

      expect(within(note).getByRole('heading', { level: 2, name: 'In short' })).toBeTruthy()
      const document = screen.getByRole('region', { name: TITLE })
      expect(note.compareDocumentPosition(document) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('says in plain words what the policy holds', () => {
      const text = summary().textContent

      expect(text).toContain('We sell no data and show no advertising.')
      expect(text).toContain('the convention controls the data of your order')
      expect(text).toContain('No tracking or advertising cookies.')
      expect(text).toContain('delete your account yourself')
      expect(text).toContain(CONTACT_EMAIL)
    })

    it('says it binds nothing, and that the policy in force is the Polish text, from its day', () => {
      expect(summary().textContent).toContain(
        'This summary is not part of the privacy policy. The privacy policy in force from December 22, 2026 is the Polish text below.',
      )
    })
    it('writes the day in the reader’s language', () => {
      i18n.loadAndActivate({ locale: 'pl', messages: {} })
      try {
        expect(summary().textContent).toContain('The privacy policy in force from 22 grudnia 2026')
      } finally {
        i18n.loadAndActivate({ locale: 'en', messages: {} })
      }
    })
  })

  describe('the document', () => {
    it('is in Polish, headed by its own title', () => {
      renderWithProviders(<PrivacyPage />)

      const document = screen.getByRole('region', { name: TITLE })
      expect(document.getAttribute('lang')).toBe('pl')
      expect(within(document).getByRole('heading', { level: 2, name: TITLE })).toBeTruthy()
    })

    it('fills in every value it names', () => {
      expect(policy()).not.toContain('{{')
    })

    // The policy states what PRODUCT.md 10 states about two-factor authentication.
    // docs/specs/0034-pending-invitations.md, I1, I2, I7 and I8.
    it('says what an invitation to a team keeps, who sees it and for how long', () => {
      const text = policy()

      expect(text).toContain(
        'Gdy ktoś zaprasza cię do zespołu konwentu: twój adres e-mail, uprawnienia, które masz dostać, i to, kto cię zaprosił.',
      )
      expect(text).toContain(
        'Zaproszenie do zespołu konwentu, lit. f: prawnie uzasadniony interes konwentu w budowaniu zespołu.',
      )
      expect(text).toContain(
        'Zaproszenie do zespołu konwentu widzą organizatorzy, którzy mają wgląd w ten zespół. Kto otworzy link z zaproszenia, zobaczy adres e-mail, na który je wysłano.',
      )
      expect(text).toContain(
        'Zaproszenie do zespołu konwentu wraz z adresem e-mail i uprawnieniami: do jego przyjęcia albo wycofania, a jeśli wygaśnie – jeszcze przez 30 dni. Zaproszenie zawieszonego konwentu może zostać dłużej: do przywrócenia albo usunięcia konwentu.',
      )
      expect(text).not.toContain('niczego nie zapisuje')
      // Its basis is a legitimate interest, so the invited person may object (GDPR, Art. 21).
      expect(text).toContain(
        'sprzeciwu wobec przetwarzania opartego na naszym prawnie uzasadnionym interesie albo interesie konwentu: logów, kopii zapasowych, zgłoszeń profili, map i zaproszeń do zespołu konwentu.',
      )
    })

    it('lists the invitations you sent among what goes with a deleted account', () => {
      expect(policy()).toContain(
        'członkostwa w zespołach konwentów oraz wysłane przez ciebie zaproszenia, których nikt jeszcze nie przyjął',
      )
    })

    it('says what two-factor authentication stores, and that only hashes of the recovery codes stay', () => {
      const text = policy()

      expect(text).toContain('uwierzytelnianie dwuskładnikowe')
      expect(text).toContain('skróty dziesięciu jednorazowych kodów odzyskiwania')
      expect(text).toContain('Nikt nie odczyta tych kodów z powrotem')
    })

    it('names the email that tells you two-factor authentication was turned off', () => {
      expect(policy()).toContain('powiadomienie o wyłączeniu uwierzytelniania dwuskładnikowego')
    })

    it('says how long unused and used recovery codes stay', () => {
      const text = policy()

      expect(text).toContain(
        'Twoje niewykorzystane kody odzyskiwania: do wyłączenia uwierzytelniania dwuskładnikowego.',
      )
      expect(text).toContain(
        'Skrót kodu odzyskiwania, który został użyty: jako zapis, do usunięcia konta.',
      )
    })

    it('lists two-factor authentication among what goes with a deleted account', () => {
      expect(policy()).toContain('uwierzytelnianie dwuskładnikowe wraz z kodami odzyskiwania')
    })

    // docs/specs/0016-public-profile.md, M6.
    it('says what a profile holds and that the account publishes it', () => {
      const text = policy()

      expect(text).toContain(
        'Twój profil, jeśli go wypełnisz: opis, zaimki, miasto lub region, linki i zainteresowania oraz awatar.',
      )
      expect(text).toContain('prywatny, dopóki go nie opublikujesz')
    })

    // docs/specs/0017-public-name.md, Screens: the privacy page.
    it('says who sees the first and the last name, and that anyone reads the public name', () => {
      const text = policy()

      expect(text).toContain(
        'Twoje konto: imię i nazwisko, nazwa publiczna, adres e-mail i wybrany język interfejsu.',
      )
      expect(text).toContain(
        'Twoją nazwę publiczną widzi każdy. Imię i nazwisko widzą tylko administratorzy OPOS oraz organizatorzy konwentów, u których kupujesz albo z którymi współpracujesz.',
      )
      expect(text).toContain(
        'Twoja nazwa publiczna pokazuje się na profilu, a gdy jesteś prelegentem, także w programie; twoje imię i nazwisko nie pokazują się nigdzie.',
      )
    })

    it('says who reads a published profile, an avatar and the public name', () => {
      const text = policy()

      expect(text).toContain('Opublikowany profil czyta każdy, bez logowania')
      expect(text).toContain('Awatar jest publiczny od chwili wgrania')
    })

    it('says what a report of a profile keeps, and for how long', () => {
      const text = policy()

      expect(text).toContain('adres e-mail, jeśli go podasz')
      expect(text).toContain('do dwunastu miesięcy po jego zamknięciu')
    })

    it('lists the profile and the avatar among what goes with a deleted account', () => {
      expect(policy()).toContain('twój profil z awatarem')
    })

    // docs/adr/0129: the maps' tiles come from OpenFreeMap with no consent asked.
    it('names the service the maps load from, what it receives and that it keeps no address', () => {
      const text = policy()

      // Every map: the portal's, on the home page and an edition's, and the panel's.
      expect(text).toContain(
        'Mapy w portalu (na stronie głównej i stronie edycji) oraz mapa dojazdu w panelu organizatora',
      )
      expect(text).toContain('umożliwienie organizatorom wskazania tego miejsca')
      expect(text).toContain(
        'twój adres IP oraz informacje techniczne wysyłane standardowo przez przeglądarkę',
      )
      expect(text).toContain('nie przechowuje adresów IP w logach dostępu')
      expect(text).toContain('nie zapisuje plików cookie')
    })

    it('says what an error report holds, what is taken out of it, where it stays and for how long', () => {
      const text = policy()

      expect(text).toContain('co zawiodło, w którym miejscu kodu OPOS i w której wersji')
      expect(text).toContain('usuwa z niego adresy e-mail i wszystko, co wygląda na hasło')
      expect(text).toContain('pozostają w naszej infrastrukturze w UE')
      expect(text).toContain('Komunikat błędu może jedynie przytoczyć wartość')
      expect(text).toContain(
        'na swoim kanale w Discordzie, usłudze spoza UE; oba podają nazwę błędu i przytaczają jego komunikat',
      )
      expect(text).toContain('są przechowywane przez 14 dni')
    })

    // GDPR Art. 13(1)(a): who the controller is and how to reach them.
    it('names the controller with their business, address and NIP, and where to write', () => {
      const text = policy()

      expect(text).toContain(
        'Administratorem danych twojego konta i tego, co robisz na platformie, jest Jakub Neumann, prowadzący działalność gospodarczą pod firmą Jakub Neumann Yavi, ul. Kazimierza Morawskiego 5 lok. 127, 30-102 Kraków, NIP 6772248186.',
      )
      expect(text).toContain(`W sprawach dotyczących danych osobowych pisz na ${CONTACT_EMAIL}.`)
    })

    // docs/PRODUCT.md, 10: the convention controls the data of its orders, OPOS processes it.
    it('says the convention controls the data of its orders and OPOS processes it on its behalf', () => {
      const text = policy()

      expect(text).toContain('administratorem danych zamówienia jest konwent, który sprzedaje')
      expect(text).toContain('w imieniu konwentu i na jego polecenie')
      expect(text).toContain('widnieją na każdej stronie sklepu oraz w wiadomościach e-mail')
      expect(text).toContain(
        'Płatność obsługuje dostawca płatności wybrany przez konwent: Przelewy24 albo Stripe.',
      )
      expect(text).toContain('osobnym administratorem tych danych')
    })

    // docs/PRODUCT.md, 10: what an order keeps.
    it('lists what an order holds, a ticket holder’s name as given, not a first and last name', () => {
      const text = policy()

      expect(text).toContain(
        'adres e-mail podany w zamówieniu, zawartość zamówienia, odpowiedzi w polach dodatkowych edycji, zaakceptowane zgody oraz treść wysłanych wiadomości e-mail',
      )
      expect(text).toContain(
        'Przechowujemy też imię (lub pseudonim) i przedział wiekowy posiadacza akredytacji.',
      )
      expect(text).toContain(
        'OPOS przechowuje tylko kwotę, czas i identyfikator płatności nadany przez dostawcę.',
      )
    })

    // GDPR Art. 13(1)(c) and (2)(e).
    it('gives each purpose its legal basis and says what is required for what', () => {
      const text = policy()

      expect(text).toContain(
        'art. 6 ust. 1 rozporządzenia Parlamentu Europejskiego i Rady (UE) 2016/679 (RODO)',
      )
      expect(text).toContain('lit. b: umowa, czyli regulamin platformy')
      expect(text).toContain('lit. c')
      expect(text).toContain('lit. f: nasz prawnie uzasadniony interes')
      expect(text).toContain('Bez adresu e-mail i nazwy publicznej nie założysz jednak konta')
    })

    // GDPR Art. 13(1)(e).
    it('names who receives the data and on what terms', () => {
      const text = policy()

      expect(text).toContain('Nie sprzedajemy danych i nie przekazujemy ich reklamodawcom.')
      expect(text).toContain('Scaleway SAS (Francja)')
      expect(text).toContain('Supabase, w centrum danych we Frankfurcie')
      expect(text).toContain('OVH SAS (Francja)')
      expect(text).toContain('Discorda, gdy zespół dostaje powiadomienie o nowym błędzie')
      expect(text).toContain(
        'Scaleway, Supabase i OVH przetwarzają dane wyłącznie na nasze polecenie, na podstawie umów powierzenia przetwarzania danych.',
      )
      expect(text).toContain(
        'Wiadomości e-mail trafiają z platformy do usługi Transactional Email firmy Scaleway wyłącznie przez szyfrowane połączenie.',
      )
    })

    // GDPR Art. 13(1)(f).
    it('says what leaves the EEA, to whom and on what basis', () => {
      const text = policy()

      expect(text).toContain('w Stanach Zjednoczonych i Singapurze')
      expect(text).toContain('standardowych klauzul umownych')
      expect(text).toContain('Google LLC w Stanach Zjednoczonych')
      expect(text).toContain('Discord Inc. w Stanach Zjednoczonych')
      expect(text).toContain('EU-US Data Privacy Framework')
    })

    it('says what the server logs record, why and for how long, and what the sign-in records keep', () => {
      const text = policy()

      expect(text).toContain(
        'twój adres IP, datę i godzinę, adres internetowy, który otwierasz, i kod odpowiedzi',
      )
      expect(text).toContain('Logi serwera: 14 dni.')
      expect(text).toContain(
        'Nasz serwis logowania zapisuje każde logowanie i każdą zmianę twoich metod logowania razem z twoim adresem e-mail oraz, jeśli go zna, twoim adresem IP.',
      )
    })

    // docs/PRODUCT.md, 10, and docs/adr/0082: how long orders, backups and messages stay.
    it('says how long orders, backups and messages stay', () => {
      const text = policy()

      expect(text).toContain('przez co najmniej pięć lat od zakończenia ich edycji')
      expect(text).toContain('Są szyfrowane i przechowywane najwyżej przez sześć miesięcy')
      expect(text).toContain(
        `Wiadomości wysłane na ${CONTACT_EMAIL}: do zamknięcia sprawy, a potem najwyżej przez 12 miesięcy`,
      )
    })

    // GDPR Art. 13(2)(b), (d) and (f).
    it('lists every right, how to use it, and the supervisory authority', () => {
      const text = policy()

      expect(text).toContain('otrzymania danych, które przetwarzamy na podstawie umowy')
      expect(text).toContain(
        'sprzeciwu wobec przetwarzania opartego na naszym prawnie uzasadnionym',
      )
      expect(text).toContain('Odpowiemy w ciągu miesiąca.')
      expect(text).toContain(
        'Nie podejmujemy wobec ciebie decyzji w sposób zautomatyzowany i nie profilujemy cię.',
      )
      expect(text).toContain('ul. Stawki 2, 00-193 Warszawa')
    })

    // A review is named by its public name; only the administrators of OPOS learn an anonymous author.
    it('says a review shows the public name, and who may learn an anonymous author', () => {
      const text = policy()

      expect(text).toContain(
        'Opinia pokazuje twoją nazwę publiczną albo „anonimowo”, jeśli tak wybierzesz',
      )
      expect(text).toContain(
        'to, kto napisał opinię, sprawdzają tylko administratorzy OPOS, gdy wymaga tego zgłoszenie',
      )
    })

    // GDPR Art. 14: a ticket holder's data does not come from the ticket holder.
    it('tells a ticket holder ordered for by someone else how to use their rights', () => {
      const text = policy()

      expect(text).toContain('Konto może założyć osoba, która ukończyła 16 lat.')
      expect(text).toContain('jego rodzic lub opiekun')
    })

    it('says from when the policy is in force', () => {
      expect(policy()).toContain('Ta polityka obowiązuje od 22 grudnia 2026 r.')
    })

    it('links the supervisory authority and the maps’ own policy in a new tab', () => {
      renderWithProviders(<PrivacyPage />)

      const authority = screen.getByRole('link', { name: 'uodo.gov.pl' })
      expect(authority.getAttribute('href')).toBe('https://uodo.gov.pl')
      expect(authority.getAttribute('target')).toBe('_blank')
      expect(
        screen.getByRole('link', { name: 'jego polityka prywatności' }).getAttribute('href'),
      ).toBe('https://openfreemap.org/privacy/')
    })
  })
})
