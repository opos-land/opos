/**
 * The controller of the platform's personal data: the business that runs OPOS, as the privacy
 * policy names it under GDPR Art. 13(1)(a)
 * (docs/adr/0199-name-the-business-that-runs-opos-in-its-privacy-policy.md). Its names and its
 * address are written as registered, and never translated.
 */
export const OPERATOR = {
  person: 'Jakub Neumann',
  business: 'Jakub Neumann Yavi',
  street: 'ul. Kazimierza Morawskiego 5 lok. 127',
  city: '30-102 Kraków',
  nip: '6772248186',
} as const

/** The day the privacy policy in its current wording came into force. */
export const PRIVACY_POLICY_IN_FORCE_FROM = '2026-12-22'

/** The day the platform's terms in their current wording came into force. */
export const TERMS_IN_FORCE_FROM = '2026-12-21'
