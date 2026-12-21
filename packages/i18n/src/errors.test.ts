import { setupI18n } from '@lingui/core'
import { describe, expect, it } from 'vitest'
import { activateLocale } from './catalog'
import { errorMessage, unknownError } from './errors'

describe('errorMessage', () => {
  it.each([
    [
      'file.type-refused',
      'Tego pliku nie można tu przyjąć: ten format nie jest dozwolony albo plik jest uszkodzony. Wybierz inny plik.',
    ],
    ['file.too-large', 'Ten plik jest za duży. Wybierz mniejszy.'],
    [
      'file.limit-reached',
      'Nie ma już miejsca na kolejne pliki. Usuń te, których nie potrzebujesz.',
    ],
    ['storage.unavailable', 'Pliki są chwilowo niedostępne. Spróbuj ponownie za chwilę.'],
    ['images.unavailable', 'Obrazy są chwilowo niedostępne. Spróbuj ponownie za chwilę.'],
  ])('says why %s refused a file, in Polish', async (code, rendered) => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(errorMessage(code)).not.toBe(unknownError)
    expect(i18n._(errorMessage(code))).toBe(rendered)
  })

  // docs/specs/0024-link-previews.md, I1: the refusal names the size the picture needs.
  it('says how large a picture must be', async () => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    const message = { ...errorMessage('images.too-small'), values: { width: 1200, height: 630 } }

    expect(i18n._(message)).toBe(
      'Ten obraz jest za mały: musi mieć co najmniej 1200 × 630 px. Wybierz większy.',
    )
  })

  // docs/specs/0026-age-band-messages-and-blocks.md: what blocking an age band refuses, in the
  // glossary's words for a ticket and a ticket type.
  it.each([
    [
      'catalog.age-band-blocked',
      'Ten rodzaj akredytacji dopuszcza przedział wiekowy, któremu ta edycja nie sprzedaje akredytacji. Wyłącz ten przedział w rodzaju akredytacji albo zdejmij blokadę.',
    ],
    [
      'checkout.age-band-blocked',
      'Ta edycja nie sprzedaje akredytacji wybranemu przedziałowi wiekowemu. Przeczytaj komunikat konwentu.',
    ],
  ])('says why %s refused, in Polish', async (code, rendered) => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(i18n._(errorMessage(code))).toBe(rendered)
  })

  // The page blocks several bands at once: the refusal names the band and counts the ticket types.
  it.each([
    [
      { band: 'child', count: 1, ticketTypes: 'VIP' },
      'Nie można zablokować przedziału wiekowego „Dziecko”, dopóki dopuszcza go rodzaj akredytacji VIP. Najpierw wyłącz go w tym rodzaju akredytacji.',
      'The age band Child cannot be blocked while the ticket type VIP allows it. Turn it off in that ticket type first.',
    ],
    [
      { band: 'senior', count: 2, ticketTypes: 'Weekend, VIP' },
      'Nie można zablokować przedziału wiekowego „Senior”, dopóki dopuszczają go rodzaje akredytacji Weekend, VIP. Najpierw wyłącz go w tych rodzajach akredytacji.',
      'The age band Senior cannot be blocked while the ticket types Weekend, VIP allow it. Turn it off in those ticket types first.',
    ],
    [
      { band: 'teen', count: 5, ticketTypes: 'A, B, C, D, E' },
      'Nie można zablokować przedziału wiekowego „Nastolatek”, dopóki dopuszczają go rodzaje akredytacji A, B, C, D, E. Najpierw wyłącz go w tych rodzajach akredytacji.',
      'The age band Teen cannot be blocked while the ticket types A, B, C, D, E allow it. Turn it off in those ticket types first.',
    ],
  ])('names the band and the ticket types that still allow it: %o', async (values, pl, en) => {
    const message = { ...errorMessage('shop.age-band-allowed'), values }
    const polish = setupI18n()
    await activateLocale(polish, 'pl')
    const english = setupI18n()
    await activateLocale(english, 'en')

    expect(polish._(message)).toBe(pl)
    expect(english._(message)).toBe(en)
  })

  it('maps a known code', async () => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(i18n._(errorMessage('tenant.slug-taken'))).toBe(
      'Ten adres internetowy jest już zajęty przez inny konwent.',
    )
  })

  // The setup of the shop (docs/specs/0002-shop-setup.md): what an org reads when the shop or its
  // payment provider refuses.
  it.each([
    ['shop.open', 'Sklep jednej z edycji tego konwentu jest otwarty. Najpierw go zamknij.'],
    ['shop.not-ready', 'Sklepu nie można jeszcze otworzyć: brakuje czegoś, czego potrzebuje.'],
    [
      'shop.verification-not-ready',
      'Linku weryfikacyjnego nie można jeszcze wygenerować: brakuje czegoś, czego potrzebuje.',
    ],
    [
      'shop.verification-link-exists',
      'Sklep ma już działający link weryfikacyjny. Wygeneruj nowy, jeśli ma go zastąpić.',
    ],
    [
      'provider.credentials-refused',
      'Dostawca płatności odrzucił te dane dostępowe. Sprawdź je i spróbuj ponownie.',
    ],
    ['provider.unavailable', 'Dostawca płatności nie odpowiada. Spróbuj ponownie za chwilę.'],
    ['document.in-use', 'Do tego dokumentu odsyła zgoda. Najpierw zmień lub usuń tę zgodę.'],
    ['shop.closed', 'Ten sklep w tej chwili nie prowadzi sprzedaży.'],
    // docs/specs/0023-test-a-shop-with-a-test-account.md.
    [
      'shop.test-account-not-ready',
      'Konto testowe konwentu nie jest jeszcze gotowe. Najpierw podłącz je w ustawieniach sklepu.',
    ],
    [
      'shop.testing',
      'Sklep jednej z edycji tego konwentu jest w trybie testowym. Najpierw zakończ test.',
    ],
    ['order.test', 'To zamówienie testowe: nikogo nie wpuszcza i nic z niego nie jest wydawane.'],
    [
      'catalog.in-use',
      'Ta zmiana usunęłaby coś, co jest już w zamówieniu. Zamiast usuwać, ukryj tę pozycję: zniknie z oferty, a w zamówieniach pozostanie.',
    ],
    [
      'consent.in-use',
      'To zostało już zaakceptowane w zamówieniu, więc nie można tego usunąć. Zamiast usuwać, ukryj to: zniknie ze sklepu, a w zamówieniach pozostanie.',
    ],
    [
      'consent.accepted',
      'Ta zgoda została już zaakceptowana w zamówieniu, więc jej zdania nie można zmienić. Ukryj ją i dodaj nową zgodę z nowym zdaniem.',
    ],
    [
      'shop.payments-under-way',
      'Płatność za zamówienie w tym konwencie może jeszcze zostać potwierdzona na tym koncie: zamówienie oczekuje na płatność, wygasło w ciągu ostatnich 24 godzin z rozpoczętą płatnością albo ma płatność rozpoczętą w ciągu ostatnich 24 godzin, która nie została jeszcze potwierdzona. Do tego czasu możesz tylko poprawić dane dostępowe tego samego konta.',
    ],
    ['edition.has-orders', 'Ta edycja ma zamówienia, więc nie można jej usunąć.'],
    [
      'tenant.has-orders',
      'Ten konwent ma zamówienia, które przechowujemy co najmniej pięć lat. Nie można go usunąć.',
    ],
    [
      'order.total-changed',
      'Kwota twojego zamówienia się zmieniła. Sprawdź nową kwotę i ją potwierdź.',
    ],
    [
      'order.total-too-high',
      'Kwota tego zamówienia jest większa, niż może mieć jedno zamówienie. Usuń z niego coś albo podziel je na kilka zamówień.',
    ],
    [
      'order.total-too-low',
      'Kwota tego zamówienia jest mniejsza, niż dostawca płatności może pobrać. Dodaj coś do zamówienia.',
    ],
    ['order.consent-missing', 'Zaakceptuj każdą wymaganą zgodę, żeby złożyć zamówienie.'],
    [
      'order.account-required',
      'Zamówienie, za które nie ma nic do zapłaty, albo zamówienie z bezpłatną akredytacją można złożyć tylko po zalogowaniu. Zaloguj się albo załóż konto i złóż zamówienie ponownie.',
    ],
    [
      'order.free-ticket-taken',
      'Konto tego zamówienia ma już inną bezpłatną akredytację na tę edycję. Odrzuć płatność albo najpierw anuluj tamto zamówienie.',
    ],
    [
      'order.free-ticket-held',
      'Twoje konto ma już bezpłatną akredytację na tę edycję, a jedno konto może mieć tylko jedną. Wybierz płatną akredytację.',
    ],
    [
      'order.consent-changed',
      'Dokument jednej ze zgód zmienił się, odkąd ta strona została otwarta. Przeczytaj go i zaakceptuj zgodę ponownie, żeby złożyć zamówienie.',
    ],
    ['order.email-refused', 'Dostawca płatności nie przyjmuje tego adresu e-mail. Użyj krótszego.'],
    [
      'order.too-many-unpaid',
      'Ten adres e-mail ma już zamówienia oczekujące na płatność. Opłać jedno z nich albo poczekaj, aż wygaśnie.',
    ],
    ['bot-check.failed', 'Nie udało się potwierdzić, że nie jesteś robotem. Spróbuj ponownie.'],
    ['order.hold-ended', 'Czas na opłacenie tego zamówienia minął. Złóż nowe zamówienie.'],
    ['order.already-paid', 'To zamówienie nie czeka już na płatność. Sprawdź jego status.'],
    ['order.not-cancelable', 'Anulować można tylko opłacone zamówienie.'],
    ['order.not-paid', 'To można zrobić tylko z opłaconym zamówieniem.'],
    ['scan.already-handed-out', 'To zostało już wydane.'],
    ['discount-code.taken', 'Inny kod rabatowy tej edycji ma już tę treść. Wybierz inną.'],
    ['discount-code.refused', 'Tego kodu nie można użyć w tym zamówieniu.'],
    [
      'order.not-extendable',
      'Do tego zamówienia nie można nic dokupić: dokupuje się tylko do własnego, opłaconego zamówienia.',
    ],
    [
      'discount-code.in-use',
      'Ten kod rabatowy został już użyty w zamówieniu, więc nie można go usunąć. Zamiast usuwać, zakończ go: kupujący nie użyją go więcej, a w zamówieniach pozostanie.',
    ],
    ['scan.not-valid', 'Ten kod QR jest nieważny.'],
    ['scanner.name-taken', 'Inny skaner tej edycji ma już tę nazwę. Wybierz inną.'],
    [
      'scanner.outlives-org',
      'Skaner nie może działać dłużej niż twój dostęp do konwentu. Ustaw wcześniejszy koniec albo poproś organizatora, którego dostęp trwa dłużej.',
    ],
    [
      'invitation.revoked',
      'To zaproszenie nie jest już ważne. Otwórz najnowszy e-mail z zaproszeniem albo poproś organizatorów konwentu o nowe.',
    ],
    [
      'invitation.pending',
      'Na ten adres e-mail wysłano już zaproszenie. Możesz wysłać je ponownie albo cofnąć na stronie zespołu.',
    ],
    [
      'scanner.ended',
      'Dostęp tego skanera został cofnięty albo wygasł, więc skaner nie dostanie nowego kodu parowania. Włącz nowy skaner.',
    ],
    [
      'scanner.code-refused',
      'Ten kod parowania nie działa: został już użyty albo wygasł. Poproś organizatora o nowy.',
    ],
    [
      'scanner.revoked',
      'Ten skaner już nie działa: jego dostęp został cofnięty albo wygasł. Sparuj telefon ponownie.',
    ],
    [
      'scanner.stopped',
      'Ten skaner jest chwilowo zatrzymany: organizator, który go włączył, nie może teraz zarządzać akredytacjami. Poproś organizatora o przywrócenie tego dostępu i spróbuj ponownie.',
    ],
    [
      'production.before-deadline',
      'Liczby do produkcji będą gotowe po upływie terminu przedsprzedaży.',
    ],
    ['order.not-in-review', 'To zamówienie nie jest już do wyjaśnienia. Sprawdź jego status.'],
    [
      'order.not-correctable',
      'Tego zamówienia nie można tak poprawić: poprawia się tylko opłacone zamówienie, a zamówienie ręczne nie ma adresu e-mail.',
    ],
    [
      'order.unavailable',
      'Coś z twojego zamówienia nie jest już dostępne. Sprawdź zamówienie i spróbuj ponownie.',
    ],
    [
      'ticket-type.tiers-overlap',
      'Dwa progi cenowe obejmują ten sam czas. Rodzaj akredytacji ma w danej chwili jedną cenę: zmień daty tak, aby progi się nie nakładały.',
    ],
  ] as const)('says %s in Polish', async (code, text) => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(errorMessage(code)).not.toBe(unknownError)
    expect(i18n._(errorMessage(code))).toBe(text)
  })

  it.each([
    ['document.too-many', 'Ta edycja osiągnęła limit dokumentów: 30.'],
    ['document.too-many-versions', 'Ten dokument osiągnął limit wersji: 30.'],
    ['consent.too-many', 'Ta edycja osiągnęła limit zgód: 30.'],
    ['scanner.limit-reached', 'Ta edycja osiągnęła limit włączonych skanerów: 30.'],
    ['catalog.limit-reached', 'Ta lista osiągnęła limit pozycji: 30.'],
    // An edition's partners (docs/specs/0018-edition-partners.md, S4 and P6).
    ['partner-section.limit-reached', 'Ta edycja osiągnęła limit sekcji partnerów: 30.'],
    ['partner.limit-reached', 'Ta edycja osiągnęła limit partnerów: 30.'],
    // An edition's questions (docs/specs/0019-edition-faq.md, Q5).
    ['question.limit-reached', 'Ta edycja osiągnęła limit pytań: 30.'],
    // An edition's map (docs/specs/0021-edition-map.md, T5 and S4).
    ['travel-option.limit-reached', 'Ta edycja osiągnęła limit dojazdów: 30.'],
    ['spot.limit-reached', 'Ta edycja osiągnęła limit punktów: 30.'],
  ] as const)('says %s in Polish, with the limit', async (code, text) => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(errorMessage(code)).not.toBe(unknownError)
    expect(i18n._({ ...errorMessage(code), values: { limit: 30 } })).toBe(text)
  })

  // docs/specs/0031-confirm-a-provider-accounts-activation.md, A1 and A2.
  it.each([
    [
      'provider.not-connected',
      'Żadne konto u dostawcy płatności nie jest podłączone. Najpierw je podłącz.',
    ],
    [
      'provider.activation-not-asked',
      'Ten dostawca płatności nie wymaga potwierdzenia, że aktywował konto.',
    ],
    [
      'provider.account-changed',
      'Konto u dostawcy płatności zostało w międzyczasie podłączone na nowo. Odśwież stronę i potwierdź aktywację właściwego konta.',
    ],
  ])('says in Polish why %s refuses the confirmation of an activation', async (code, rendered) => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(errorMessage(code)).not.toBe(unknownError)
    expect(i18n._(errorMessage(code))).toBe(rendered)
  })

  it('says in Polish how much orders hold of a limit set below it', async () => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(errorMessage('catalog.below-held')).not.toBe(unknownError)
    expect(i18n._({ ...errorMessage('catalog.below-held'), values: { held: 12 } })).toBe(
      'Zamówienia zajmują już więcej, niż wynosi ten limit: 12. Ustaw limit nie niższy od tej liczby.',
    )
  })

  it('says in Polish that the variants changed under a form, and what to do', async () => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(errorMessage('catalog.variants-changed')).not.toBe(unknownError)
    expect(i18n._(errorMessage('catalog.variants-changed'))).toBe(
      'Warianty tego gadżetu zmieniły się, odkąd ta strona je wczytała. Formularz pokazuje je teraz w obecnej postaci: wprowadź swoje zmiany ponownie i zapisz.',
    )
  })

  // The code answers a write that waited too long for its convention and one Postgres ended for
  // another to go on, on any route: the sentence names no convention, since a route may have none.
  it('says in Polish that a write gave way to another change, whatever it was changing', async () => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(errorMessage('request.busy')).not.toBe(unknownError)
    expect(i18n._(errorMessage('request.busy'))).toBe(
      'Nie można tego teraz zrobić, bo trwa inna zmiana. Spróbuj ponownie za chwilę.',
    )
    expect(errorMessage('request.busy').message).toBe(
      'This cannot be done right now, because another change is under way. Try again in a moment.',
    )
  })

  it('says that a convention is suspended, with the glossary rendering', async () => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(errorMessage('tenant.suspended')).not.toBe(unknownError)
    expect(i18n._(errorMessage('tenant.suspended'))).toBe(
      'Ten konwent jest zawieszony. Skontaktuj się z administratorami OPOS, aby dowiedzieć się więcej.',
    )
  })

  it.each([
    [
      'tenant.slug-retired',
      'Ten adres internetowy należał do usuniętego konwentu i nie można go użyć ponownie.',
    ],
    ['tenant.not-suspended', 'Usunąć można tylko zawieszony konwent. Najpierw go zawieś.'],
    [
      'account.is-admin',
      'To konto należy do administratora. Najpierw trzeba mu odebrać rolę administratora.',
    ],
    [
      'admin.mfa-not-enabled',
      'Administrator musi mieć włączone uwierzytelnianie dwuskładnikowe. Włącz je w portalu, a potem poproś o ponowne nadanie roli.',
    ],
    [
      'admin.grant-outdated',
      'Uwierzytelnianie dwuskładnikowe tego konta zmieniło się od nadania roli administratora. Poproś o ponowne nadanie roli.',
    ],
  ])('renders %s of the admin application in Polish', async (code, rendering) => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(errorMessage(code)).not.toBe(unknownError)
    expect(i18n._(errorMessage(code))).toBe(rendering)
  })

  it('tells an outage of Supabase Auth apart from a generic failure', async () => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(errorMessage('server.unavailable')).not.toBe(unknownError)
    expect(i18n._(errorMessage('server.unavailable'))).toBe(
      'Usługa jest chwilowo niedostępna. Spróbuj ponownie za chwilę.',
    )
  })

  it('tells a link opened in another browser apart from a generic failure', async () => {
    // auth-js reports a PKCE code without its verifier, as on another device.
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(errorMessage('auth.pkce_code_verifier_not_found')).not.toBe(unknownError)
    expect(i18n._(errorMessage('auth.pkce_code_verifier_not_found'))).toBe(
      'Otwórz link w przeglądarce, w której o niego poproszono, albo poproś tam o nowy link.',
    )
  })

  it.each([
    [
      'mfa.code-invalid',
      'Kod jest nieprawidłowy, wygasł lub został już użyty. Sprawdź go i spróbuj ponownie.',
    ],
    ['mfa.already-enabled', 'Uwierzytelnianie dwuskładnikowe jest już włączone dla tego konta.'],
    ['mfa.not-required', 'To konto nie potrzebuje teraz kodu.'],
    ['mfa.not-enabled', 'Uwierzytelnianie dwuskładnikowe nie jest włączone dla tego konta.'],
  ])('translates %s of the two-factor routes', async (code, expected) => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(errorMessage(code)).not.toBe(unknownError)
    expect(i18n._(errorMessage(code))).toBe(expected)
  })

  it('names the address of a speaker without an account, from the params of the error', async () => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    const descriptor = errorMessage('speaker.account-not-found')
    expect(i18n._({ ...descriptor, values: { email: 'kasia@example.com' } })).toBe(
      'Żadne potwierdzone konto nie używa adresu e-mail kasia@example.com. Poproś prelegenta o założenie konta, jeśli jeszcze go nie ma, i potwierdzenie tego adresu e-mail.',
    )
  })

  it('names the limit of programme items, from the params of the error', async () => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    const descriptor = errorMessage('program.too-many-items')
    expect(i18n._({ ...descriptor, values: { limit: 1000 } })).toBe(
      'Ta edycja osiągnęła limit punktów programu: 1000.',
    )
  })

  it('says why an item of a past edition takes no like', async () => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(i18n._(errorMessage('like.edition-ended'))).toBe(
      'Ta edycja już się skończyła, więc nie można polubić jej punktów programu.',
    )
  })

  // A limit can run for an hour, so the message promises no moment.
  it('asks to come back later above a rate limit', async () => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(i18n._(errorMessage('request.rate-limited'))).toBe(
      'Zbyt wiele prób. Spróbuj ponownie później.',
    )
  })

  it('names the two refusals of the sign-in routes', async () => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(i18n._(errorMessage('request.origin-denied'))).toBe(
      'Tego żądania nie można wykonać z tej strony. Odśwież ją i spróbuj ponownie.',
    )
    expect(i18n._(errorMessage('auth.google-failed'))).toBe(
      'Logowanie przez Google nie powiodło się. Spróbuj ponownie.',
    )
  })

  it('asks for the code of two-factor authentication when a session is below aal2', async () => {
    const i18n = setupI18n()
    await activateLocale(i18n, 'pl')

    expect(errorMessage('session.mfa-required')).not.toBe(unknownError)
    expect(i18n._(errorMessage('session.mfa-required'))).toBe(
      'To konto używa uwierzytelniania dwuskładnikowego. Wpisz kod z aplikacji uwierzytelniającej, aby kontynuować.',
    )
  })

  // docs/specs/0016-public-profile.md: publishing a profile taken down, and asking for a review of
  // one that is not.
  it.each([
    [
      'profile.taken-down',
      'An administrator took this profile down. It cannot be published until it is restored.',
      'Administrator zdjął ten profil. Nie da się go opublikować, dopóki nie zostanie przywrócony.',
    ],
    [
      'profile.not-taken-down',
      'This profile is not taken down, so there is nothing to review.',
      'Ten profil nie jest zdjęty, więc nie ma czego sprawdzać.',
    ],
  ])('says why %s refused a change of a profile', async (code, en, pl) => {
    const i18n = setupI18n()

    await activateLocale(i18n, 'en')
    expect(i18n._(errorMessage(code))).toBe(en)
    await activateLocale(i18n, 'pl')
    expect(i18n._(errorMessage(code))).toBe(pl)
  })

  it('falls back to the generic message for an unknown code', () => {
    expect(errorMessage('no.such-code')).toBe(unknownError)
  })
})
